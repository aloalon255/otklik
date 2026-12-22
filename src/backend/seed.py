from database import Base, engine, SessionLocal
from models import User, Notification
from security import hash_password

def run_seed():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        admin = db.query(User).filter(User.login == "admin").first()
        if not admin:
            admin = User(
                unique_id="000000000",
                login="admin",
                email=None,
                phone=None,
                name="Главный Администратор",
                password_hash=hash_password("Admin123!"),
                role="admin",
                is_protected_admin=True,
                last_selected_role="admin"
            )
            db.add(admin)
            db.commit()
            print("Admin created: login=admin, pass=Admin123!, unique_id=000000000")
        else:
            admin.unique_id = "000000000"
            admin.email = None
            admin.phone = None
            admin.name = "Главный Администратор"
            db.commit()
            print("Admin updated.")

        news = db.query(Notification).filter(Notification.kind == "project").first()
        if not news:
            db.add(Notification(
                user_id=None,
                kind="project",
                message_ru="Добро пожаловать в Отклик! Система сбора обратной связи запущена.",
                message_en="Welcome to Otklik! The feedback system is live."
            ))
            db.commit()
    finally:
        db.close()

if __name__ == "__main__":
    run_seed()