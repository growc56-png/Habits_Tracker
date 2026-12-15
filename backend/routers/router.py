from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.core.Auth import security
from backend.core.database import Base, engine, get_db
from backend.models.models import UserModel, HabitModel, HabitDone
from backend.schemas.schemas import UserSchema, HabitSchema
from backend.queries.queries import (
    registration,
    login,
    AddHabit,
    DeleteHabit,
    ChangeHabit,
    CompleteHabit,
)

router = APIRouter()


@router.post("/setup_db")
async def setup():
    # Только для разработки: удаляет все таблицы и данные.
    async with engine.begin() as con:
        await con.run_sync(Base.metadata.drop_all)
        await con.run_sync(Base.metadata.create_all)
    return {"ok": True}


@router.post("/registration")
async def reg(
    user_reg: UserSchema,
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    return await registration(user_reg.username, user_reg.password, db)


@router.post("/login")
async def log(
    user_reg: UserSchema,
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    return await login(
        user_reg.username,
        user_reg.password,
        db=db,
        response=response,
    )


async def get_current_user(credentials, db: AsyncSession) -> UserModel:
    result = await db.execute(
        select(UserModel).where(UserModel.username == credentials.sub)
    )
    user = result.scalars().first()
    if user is None:
        raise HTTPException(status_code=401, detail="Пользователь не найден")
    return user


@router.post("/habits")
async def add_habit(
    hb: HabitSchema,
    credentials=Depends(security.access_token_required),
    db: AsyncSession = Depends(get_db),
):
    user = await get_current_user(credentials, db)
    return await AddHabit(
        user_id=user.id,
        name=hb.name,
        desc=hb.description,
        category=hb.category,
        icon=hb.icon,
        db=db,
    )


@router.get("/habits")
async def get_habits(
    credentials=Depends(security.access_token_required),
    db: AsyncSession = Depends(get_db),
):
    user = await get_current_user(credentials, db)
    today = date.today().isoformat()

    habits_result = await db.execute(
        select(HabitModel)
        .where(HabitModel.user_id == user.id)
        .order_by(HabitModel.id)
    )
    habits = habits_result.scalars().all()

    completed_result = await db.execute(
        select(HabitDone.habit_id).where(
            HabitDone.user_id == user.id,
            HabitDone.completed_on == today,
        )
    )
    completed_ids = set(completed_result.scalars().all())

    # Такой формат уже ожидает frontend/script.js (normalizeHabit).
    return [
        {
            "id": habit.id,
            "name": habit.name,
            "description": habit.description,
            "category": habit.category,
            "icon": habit.icon,
            "created_at": habit.created_at,
            "completed_today": habit.id in completed_ids,
        }
        for habit in habits
    ]


@router.delete("/habits/{habit_id}")
async def delete_habit(
    habit_id: int,
    credentials=Depends(security.access_token_required),
    db: AsyncSession = Depends(get_db),
):
    user = await get_current_user(credentials, db)
    deleted = await DeleteHabit(user_id=user.id, habit_id=habit_id, db=db)
    if not deleted:
        raise HTTPException(status_code=404, detail="Привычка не найдена")
    return {"message": "Привычка удалена"}


@router.patch("/habits/{habit_id}")
async def change_habit(
    hab: HabitSchema,
    habit_id: int,
    credentials=Depends(security.access_token_required),
    db: AsyncSession = Depends(get_db),
):
    user = await get_current_user(credentials, db)
    return await ChangeHabit(
        user_id=user.id,
        habit_id=habit_id,
        name=hab.name,
        description=hab.description,
        category=hab.category,
        icon=hab.icon,
        db=db,
    )


@router.post("/habits/{habit_id}/toggle")
async def toggle_habit(
    habit_id: int,
    credentials=Depends(security.access_token_required),
    db: AsyncSession = Depends(get_db),
):
    user = await get_current_user(credentials, db)
    completed = await CompleteHabit(user_id=user.id, habit_id=habit_id, db=db)
    return {"completed_today": completed}
