from datetime import date, datetime

from babel.dates import format_date
from fastapi import HTTPException
from passlib.context import CryptContext
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.models.models import UserModel, HabitModel, HabitDone, TimeDoneModel,TimeTasks,YearGoal
from backend.core.Auth import security, config
from fastapi import Response

pwd = CryptContext(schemes=["pbkdf2_sha256"], deprecated="auto")


async def registration(username: str, password: str, db: AsyncSession):
    result = await db.execute(
        select(UserModel).where(UserModel.username == username)
    )
    existing_user = result.scalars().first()
    if existing_user is not None:
        return {"message": "Пользователь с таким именем уже существует"}

    user = UserModel(username=username, password=pwd.hash(password))
    db.add(user)
    await db.commit()
    return {"message": "Пользователь успешно создан"}


async def login(
    username: str,
    password: str,
    db: AsyncSession,
    response: Response,
):
    result = await db.execute(
        select(UserModel).where(UserModel.username == username)
    )
    user = result.scalars().first()

    if user is None or not pwd.verify(password, user.password):
        raise HTTPException(status_code=401, detail="Неверный логин или пароль")

    token = security.create_access_token(uid=username)
    response.set_cookie(config.JWT_ACCESS_COOKIE_NAME, token, httponly=True)
    return {"message": "Успешный вход"}


async def AddHabit(
    user_id: int,
    name: str,
    desc: str,
    category: str,
    icon: str,
    db: AsyncSession,
):
    now = datetime.now()
    created_at = format_date(now, format="EEEE", locale="ru") + now.strftime(" %H:%M")
    habit = HabitModel(
        user_id=user_id,
        name=name,
        description=desc,
        category=category,
        icon=icon,
        created_at=created_at,
    )
    db.add(habit)
    await db.commit()
    await db.refresh(habit)
    return {"id": habit.id, "message": "Привычка успешно добавлена"}


async def DeleteHabit(user_id: int, habit_id: int, db: AsyncSession):
    result = await db.execute(
        select(HabitModel).where(
            HabitModel.id == habit_id,
            HabitModel.user_id == user_id,
        )
    )
    habit = result.scalars().first()
    if habit is None:
        return False

    # Сначала удаляем отметки выполнения, затем саму привычку.
    done_result = await db.execute(
        select(HabitDone).where(HabitDone.habit_id == habit_id)
    )
    for completion in done_result.scalars().all():
        await db.delete(completion)

    await db.delete(habit)
    await db.commit()
    return True


async def ChangeHabit(
    user_id: int,
    habit_id: int,
    name: str,
    description: str,
    category: str,
    icon: str,
    db: AsyncSession,
):
    result = await db.execute(
        select(HabitModel).where(
            HabitModel.id == habit_id,
            HabitModel.user_id == user_id,
        )
    )
    habit = result.scalars().first()
    if habit is None:
        raise HTTPException(status_code=404, detail="Привычка не найдена")

    habit.name = name
    habit.description = description
    habit.category = category
    habit.icon = icon
    await db.commit()
    return {"message": "Привычка успешно изменена"}


async def CompleteHabit(user_id: int, habit_id: int, db: AsyncSession) -> bool:
    # Не разрешаем отмечать чужую или несуществующую привычку.
    habit_result = await db.execute(
        select(HabitModel).where(
            HabitModel.id == habit_id,
            HabitModel.user_id == user_id,
        )
    )
    habit = habit_result.scalars().first()
    if habit is None:
        raise HTTPException(status_code=404, detail="Привычка не найдена")

    today = date.today().isoformat()
    result = await db.execute(
        select(HabitDone).where(
            HabitDone.user_id == user_id,
            HabitDone.habit_id == habit_id,
            HabitDone.completed_on == today,
        )
    )
    completion = result.scalars().first()

    if completion is not None:
        await db.delete(completion)
        await db.commit()
        return False

    db.add(
        HabitDone(
            habit_id=habit_id,
            user_id=user_id,
            completed_on=today,
        )
    )
    await db.commit()
    return True

async def create_task(user_id:int,name:str,db:AsyncSession):

    today = date.today().isoformat()

    res = await db.execute(select(TimeTasks).where(TimeTasks.name==name,TimeTasks.user_id==user_id))
    result=res.scalar_one_or_none()

    if result is not None:
        raise HTTPException(status_code=409,detail="Привычка с таким именем уже существует")


    task=TimeTasks(user_id=user_id,name=name,created_at=today)
    db.add(task)
    await db.commit()
    return {"Задача успешно добавлена"}


#patch task:
"""
1)Проверить существует ли пользователь
2)взять id пользователя
3)найти привычку в базе данных
4)получить название привычки,на которе надо изменить
5)изменяем привычку
6)сохраняем

"""

async def change_name_task(task_id:int,user_id:int,name:str,db:AsyncSession):
    res= await db.execute(select(TimeTasks).where(TimeTasks.id==task_id,TimeTasks.user_id==user_id))
    task=res.scalars().first()

    if task is None:
        raise HTTPException(status_code=401,detail="Задача не найдена")
    task.name=name

    await db.commit()
    return {"Задача успешно изменена"}



#patch yaer-goalsписание
"""
1)проверить существует ли пользователь
2)получить id пользователя
3)получить имя цели на год и описание
4)




"""




    


