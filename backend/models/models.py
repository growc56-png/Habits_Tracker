from typing import Annotated

from sqlalchemy import ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from backend.core.database import Base

intnk = Annotated[int, mapped_column(autoincrement=True, primary_key=True)]


class UserModel(Base):
    __tablename__ = "users"

    id: Mapped[intnk]
    username: Mapped[str] = mapped_column(String(20), unique=True)
    password: Mapped[str] = mapped_column()


class HabitModel(Base):
    __tablename__ = "habits"

    id: Mapped[intnk]
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    name: Mapped[str] = mapped_column(String(30))
    description: Mapped[str | None] = mapped_column()
    category: Mapped[str] = mapped_column()
    icon: Mapped[str] = mapped_column()
    created_at: Mapped[str] = mapped_column()


class HabitDone(Base):
    __tablename__ = "habit_done"
    __table_args__ = (
        UniqueConstraint(
            "user_id",
            "habit_id",
            "completed_on",
            name="uq_habit_done_user_habit_date",
        ),
    )

    id: Mapped[intnk]
    habit_id: Mapped[int] = mapped_column(ForeignKey("habits.id"))
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    completed_on: Mapped[str] = mapped_column(String(10))


class TimeDoneModel(Base):
    __tablename__ = "timedone"

    id: Mapped[intnk]
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    task_id: Mapped[int | None]= mapped_column(ForeignKey("timetasks.id"),nullable=True)
    task_name: Mapped[str] = mapped_column()
    minutes: Mapped[int] = mapped_column()
    source: Mapped[str] = mapped_column()
    created_at: Mapped[str] = mapped_column()

class TimeTasks(Base):
    __tablename__='timetasks'

    id:Mapped[intnk]
    user_id:Mapped[int]=mapped_column(ForeignKey("users.id"))
    name:Mapped[str]=mapped_column()
    created_at:Mapped[str]=mapped_column()





class YearGoal(Base):
    __tablename__ = "year_goals"

    id: Mapped[intnk]
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    title: Mapped[str] = mapped_column(String(120))
    description: Mapped[str | None] = mapped_column(nullable=True)
    year: Mapped[int] = mapped_column()
    is_completed: Mapped[bool] = mapped_column(default=False)
    created_at: Mapped[str] = mapped_column(String(10))
