"""
Notification helper.

`add()` inserts an in-app notification row. It is a small shared utility called
by the domain routers rather than an HTTP router itself.
"""
def add(db, user_id, text, path):
    db.execute(
        "INSERT INTO notifications(user_id,text,path) VALUES(%s,%s,%s)",
        (user_id, text, path),
    )
