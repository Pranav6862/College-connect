import pytest
from fastapi.testclient import TestClient

from backend.app.auth import password_hash, verify
from backend.app.db import connection
from backend.app.main import app
from backend.app.manage import reset_password, set_role
from backend.app.seed import DEMO_PASSWORD, ensure_demo_accounts


def login(role):
    client = TestClient(app)
    assert client.get('/api/auth/session').status_code == 401
    response = client.post('/api/auth/login', json={'email':f'{role}@college.demo','password':DEMO_PASSWORD})
    assert response.status_code == 200, response.text
    client.headers['X-CSRF-Token'] = response.json()['csrf']
    assert response.json()['user']['role'] == role
    return client


def test_demo_seed_idempotent_roles_and_real_logins():
    ensure_demo_accounts()
    with connection() as db:
        before = db.execute('SELECT * FROM users ORDER BY id').fetchall()
    ensure_demo_accounts()
    with connection() as db:
        assert db.execute('SELECT * FROM users ORDER BY id').fetchall() == before
    student, faculty, admin = [login(role) for role in ('student','faculty','admin')]
    assert student.get('/api/faculty/skill-gaps').status_code == 403
    assert student.get('/api/admin/users').status_code == 403
    assert faculty.get('/api/faculty/skill-gaps').status_code == 200
    assert faculty.get('/api/admin/users').status_code == 403
    assert admin.get('/api/admin/users').status_code == 200
    assert admin.get('/api/admin/reports').status_code == 200


def test_demo_repair_is_explicit_retains_records_and_revokes_sessions():
    ensure_demo_accounts()
    student = login('student')
    post = student.post('/api/posts', json={'title':'Keep me','description':'Preserve this record','category':'Experiment'}).json()
    with connection() as db:
        uid = db.execute("SELECT id FROM users WHERE email='student@college.demo'").fetchone()['id']
        db.execute('UPDATE users SET password_hash=%s,role=%s,active=false WHERE id=%s',(password_hash('ChangedPassword!2026'),'faculty',uid))
    with pytest.raises(ValueError):
        ensure_demo_accounts()
    with connection() as db:
        assert db.execute('SELECT role FROM users WHERE id=%s',(uid,)).fetchone()['role'] == 'faculty'
    ensure_demo_accounts(repair=True)
    assert student.get('/api/auth/session').status_code == 401
    fresh = login('student')
    assert any(row['id']==post['id'] for row in fresh.get('/api/posts').json())
    with connection() as db:
        assert db.execute("SELECT id FROM users WHERE email='student@college.demo'").fetchone()['id'] == uid


def test_operator_reset_and_role_assignment_revoke_sessions():
    ensure_demo_accounts()
    student = login('student')
    reset_password('student@college.demo', 'NewOperatorPassword!2026')
    assert student.get('/api/auth/session').status_code == 401
    assert TestClient(app).post('/api/auth/login',json={'email':'student@college.demo','password':DEMO_PASSWORD}).status_code == 401
    new = TestClient(app)
    assert new.post('/api/auth/login',json={'email':'student@college.demo','password':'NewOperatorPassword!2026'}).status_code == 200
    set_role('student@college.demo','faculty')
    assert new.get('/api/auth/session').status_code == 401
    assert new.post('/api/auth/login',json={'email':'student@college.demo','password':'NewOperatorPassword!2026'}).json()['user']['role']=='faculty'
    with pytest.raises(ValueError):
        set_role('admin@college.demo','student')
    with pytest.raises(ValueError):
        reset_password('student@college.demo','short')
    with pytest.raises(ValueError):
        reset_password('missing@example.test','ValidPassword!2026')


def test_corrupt_password_hash_denies_login_without_server_error():
    assert not verify('Anything!2026','damaged-hash')
    ensure_demo_accounts()
    with connection() as db:
        db.execute("UPDATE users SET password_hash='damaged-hash' WHERE email='student@college.demo'")
    assert TestClient(app).post('/api/auth/login',json={'email':'student@college.demo','password':DEMO_PASSWORD}).status_code == 401


def test_public_signup_cannot_grant_its_own_role():
    client = TestClient(app)
    body = {'email':'new-student@example.test','name':'New Student','password':'StudentSignup!2026'}
    assert client.post('/api/auth/register',json={**body,'role':'admin'}).status_code == 422
    response = client.post('/api/auth/register',json=body)
    assert response.status_code == 201
    assert response.json()['user']['role'] == 'student'
    assert client.get('/api/admin/users',headers={'X-Role':'admin'}).status_code == 403
