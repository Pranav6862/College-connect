from test_api import post_body, project_body

from backend.app.db import connection


def test_faculty_role_demand_and_supply(account):
    faculty, _ = account('faculty-demand@test.edu', 'faculty')
    learners = [account(f'learner{i}@test.edu') for i in range(10)]
    for client, _ in learners[:5]:
        assert client.put('/api/profile', json={'name':'Learner', 'skills':['Python', 'python']}).status_code == 200
    body = {**project_body(), 'skills':['React', 'react'], 'roles':[
        {'name':'Developer','required_skills':['Python', 'PYTHON'], 'desired_skills':['Rust'], 'vacancies':1},
        {'name':'Analyst','required_skills':['Python'], 'vacancies':1}]}
    p = faculty.post('/api/projects', json=body).json()
    rows = {r['skill']:r for r in faculty.get('/api/faculty/skill-gaps').json()['rows']}
    assert rows['python']['projects_requesting'] == 1
    assert rows['python']['project_ids'] == [p['id']]
    assert rows['python']['students_declaring'] == 5
    assert rows['react']['students_declaring'] == 0
    assert 'rust' not in rows
    # Filled roles no longer create role-only demand; global tags remain.
    with connection() as db:
        db.execute('INSERT INTO team_members(project_id,user_id,role) VALUES(%s,%s,%s),(%s,%s,%s)',
                   (p['id'], learners[0][1], 'Developer', p['id'], learners[1][1], 'Analyst'))
    assert faculty.get('/api/faculty/skill-gaps').json()['rows'] == []  # full project
    with connection() as db:
        db.execute('UPDATE projects SET capacity=4 WHERE id=%s', (p['id'],))
    rows = faculty.get('/api/faculty/skill-gaps').json()['rows']
    assert [r['skill'] for r in rows] == ['react']


def test_student_gaps_required_desirable_and_reviewed_learning(account):
    owner, _ = account('owner-gaps@test.edu')
    student, sid = account('student-gaps@test.edu')
    other, _ = account('other-gaps@test.edu')
    p = owner.post('/api/projects', json={**project_body(), 'roles':[
        {'name':'Developer','required_skills':['Python'], 'desired_skills':['React', 'python']},
        {'name':'Writer','required_skills':['Writing'], 'desired_skills':[]},
    ]}).json()
    post = student.post('/api/posts', json=post_body(skills=['React'], visibility='private')).json()
    assert student.put(f"/api/posts/{post['id']}/review", json={
        'skill':'React', 'revision':post['updated_at'], 'status':'Accepted',
        'destination':'learning', 'reviewed_skill':'React'}).status_code == 200
    student.put('/api/profile', json={'name':'Gap Student', 'skills':['Python']})
    other.post('/api/exchanges', json={'kind':'Offering','skill':'React','description':'Practice components','availability':'Weekly'})
    result = student.get(f"/api/projects/{p['id']}/my-skill-gaps?role=Developer").json()
    assert result['required'] == ['Python'] and result['desired'] == ['React']
    assert result['skills'] == [
        {'skill':'Python','required':True,'status':'Self-declared','source_post_ids':[]},
        {'skill':'React','required':False,'status':'Currently learning','source_post_ids':[post['id']]},
    ]
    assert len(result['partners']) == 1
    assert student.get(f"/api/projects/{p['id']}/my-skill-gaps?role=Invalid").status_code == 422
    writer = student.get(f"/api/projects/{p['id']}/my-skill-gaps?role=Writer").json()
    assert [r['skill'] for r in writer['skills']] == ['Writing']
    assert writer['partners'] == []


def test_moderation_hide_restore_without_resolving_or_deleting(account):
    admin, _ = account('admin-moderation@test.edu', 'admin')
    author, _ = account('author-moderation@test.edu')
    viewer, _ = account('viewer-moderation@test.edu')
    foreign, foreign_id = account('foreign-admin@test.edu', 'admin')
    with connection() as db:
        college = db.execute("INSERT INTO colleges(name) VALUES('Other campus') RETURNING id").fetchone()['id']
        db.execute('UPDATE users SET college_id=%s WHERE id=%s', (college, foreign_id))
    p = author.post('/api/posts', json=post_body()).json()
    file = author.post(f"/api/posts/{p['id']}/files", files={'file':('notes.txt',b'Protected moderation bytes','text/plain')}).json()
    report = viewer.post('/api/reports', json={'entity_type':'post','entity_id':p['id'],'reason':'Inappropriate content'}).json()
    path = f"/api/admin/reports/{report['id']}/moderation"
    action = {'action':'hide','reason':'Moderator review confirmed report'}
    assert viewer.post(path, json=action).status_code == 403
    assert foreign.post(path, json=action).status_code == 404
    assert admin.post(path, json=action).status_code == 200
    assert admin.post(path, json=action).status_code == 409
    assert p['id'] not in [row['id'] for row in viewer.get('/api/posts').json()]
    assert author.get(f"/api/files/{file['id']}").status_code == 404
    assert viewer.get(f"/api/files/{file['id']}").status_code == 404
    assert author.put(f"/api/posts/{p['id']}", json=post_body()).status_code == 404
    r = admin.get('/api/admin/reports').json()[0]
    assert r['status'] == 'Open' and r['moderation_hidden'] is True
    assert len(r['actions']) == 1 and r['actions'][0]['reason'] == action['reason']
    assert admin.patch(f"/api/admin/reports/{report['id']}").status_code == 200
    assert admin.get('/api/admin/reports').json()[0]['moderation_hidden'] is True
    assert admin.post(path, json={**action,'action':'restore'}).status_code == 200
    assert viewer.get(f"/api/files/{file['id']}").content == b'Protected moderation bytes'
    assert admin.get('/api/admin/reports').json()[0]['status'] == 'Resolved'
    with connection() as db:
        assert db.execute('SELECT count(*) AS n FROM posts WHERE id=%s',(p['id'],)).fetchone()['n'] == 1
        assert db.execute('SELECT count(*) AS n FROM moderation_actions WHERE report_id=%s',(report['id'],)).fetchone()['n'] == 2


def test_hidden_project_excluded_from_lists_gaps_and_decisions(account):
    admin, _ = account('admin-project-hide@test.edu', 'admin')
    owner, _ = account('owner-project-hide@test.edu')
    student, _ = account('student-project-hide@test.edu')
    faculty, _ = account('faculty-project-hide@test.edu', 'faculty')
    p = owner.post('/api/projects', json=project_body()).json()
    application = student.post(f"/api/projects/{p['id']}/applications", json={'role':'Developer','note':'Interested in Python'}).json()
    report = student.post('/api/reports', json={'entity_type':'project','entity_id':p['id'],'reason':'Inappropriate requirement'}).json()
    assert admin.post(f"/api/admin/reports/{report['id']}/moderation", json={'action':'hide','reason':'Reviewed by moderator'}).status_code == 200
    assert owner.get('/api/projects').json() == []
    assert owner.get('/api/teams').json() == []
    assert student.get('/api/applications').json() == []
    assert student.get('/api/recommendations/projects').json() == []
    assert faculty.get('/api/faculty/skill-gaps').json()['rows'] == []
    assert student.get(f"/api/projects/{p['id']}/my-skill-gaps").status_code == 404
    assert owner.patch(f"/api/applications/{application['id']}", json={'status':'Accepted'}).status_code == 404
    assert admin.post(f"/api/admin/reports/{report['id']}/moderation", json={'action':'restore','reason':'Restored after review'}).status_code == 200
    assert len(owner.get('/api/teams').json()) == 1


def test_backend_rejects_malformed_posts_and_preserves_existing_on_failed_edit(account):
    student, _ = account('validation@test.edu')
    original = student.post('/api/posts', json=post_body(date='2024-02-29')).json()
    for changes in [
        {'date':'not-a-date'}, {'date':'2026-02-30'}, {'date':'20261104'},
        {'date':'2026-1-01'}, {'date':'2026-11-04T12:00:00'},
        {'title':'   '}, {'skills':['']}, {'skills':['   ']},
        {'skills':['x'*101]}, {'skills':[123]}, {'visibility':'public'},
        {'url':'https://'}, {'url':'https://bad host/path'}, {'url':'http://localhost:bad'},
        {'url':'javascript:alert(1)'}, {'url':'https://user:password@example.test'},
        {'unexpected_field':'bad'},
    ]:
        assert student.post('/api/posts', json=post_body(**changes)).status_code == 422, changes
        assert student.put(f"/api/posts/{original['id']}", json=post_body(**changes)).status_code == 422, changes
    assert student.get('/api/posts').json()[0]['details']['date'] == '2024-02-29'
    assert student.post('/api/posts', json=post_body(date='', url='https://example.org/evidence?q=1')).status_code == 201


def test_profile_update_returns_canonical_committed_profile(account):
    student, _ = account('profile-response@test.edu')
    response = student.put('/api/profile', json={'name':'  Updated Student  ', 'course':'CS', 'skills':['Python','python']})
    assert response.status_code == 200
    assert response.json()['ok'] is True
    saved = response.json()['profile']
    assert saved == student.get('/api/profile').json()
    assert saved['name'] == 'Updated Student'
    assert len(saved['skills']) == 1
