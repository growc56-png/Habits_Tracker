
from datetime import date

from fastapi import APIRouter, Depends, HTTPException

from backend.core.Auth import security


from backend.models.models import Base, UserModel, HabitModel, HabitDone, TimeDoneModel, TimeTasks, YearGoal
from backend.core.database import async_session, engine, get_db
from backend.schemas.schemas import UserSchema, HabitSchema, TaskSchema, YearGoalCreateSchema, YearGoalUpdateSchema

from fastapi import Response

from backend.queries.queries import registration, login, AddHabit, DeleteHabit, ChangeHabit, CompleteHabit, create_task,change_name_task


from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select



router = APIRouter()



@router.post("/setup_db")
async def setup():

    async with engine.begin() as con:
        # Создаём только отсутствующие таблицы, не удаляя пользовательские данные.
        await con.run_sync(Base.metadata.create_all) 
    return {"ok": True}


# Регистрация: создаёт пользователя с хешированным паролем
@router.post('/registration')
async def reg(user_reg: UserSchema, response: Response, db: AsyncSession = Depends(get_db)):
    # user_reg — уже проверенные данные запроса: user_reg.username и user_reg.password
    user = await registration(user_reg.username, user_reg.password, db)
    return user



@router.post('/login')
async def log(user_reg: UserSchema, response: Response, db: AsyncSession = Depends(get_db)):

    user = await login(user_reg.username, user_reg.password, db=db, response=response)
    return user


# Добавление привычки — доступно только залогиненным
@router.post('/habits')
async def add_habit(
    hb: HabitSchema,

    credentials=Depends(security.access_token_required),
    db: AsyncSession = Depends(get_db),
):
    # credentials.subject — то, что мы положили в токен при входе (uid=username)
    username = credentials.sub

    # ищем пользователя в базе и берём его id
    res = await db.execute(select(UserModel).where(UserModel.username == username))
    user = res.scalars().first()
    if user is None:
        raise HTTPException(status_code=401,detail="Пользователь не найден")

    habit = await AddHabit(
        user_id=user.id,
        name=hb.name,
        desc=hb.description,
        category=hb.category,
        icon=hb.icon,
        db=db,
    )
    return habit


@router.get('/habits')
async def get_habits(db: AsyncSession = Depends(get_db), credentials=Depends(security.access_token_required)):
    username = credentials.sub

    res = await db.execute(select(UserModel).where(UserModel.username == username))
    user = res.scalars().first()
    if user is None:
        raise HTTPException(status_code=401,detail="Пользователь не найден")

    # Получаем все привычки текущего пользователя.
    habits_users = await db.execute(
        select(HabitModel).where(HabitModel.user_id == user.id)
    )
    habits_all = habits_users.scalars().all()

    # Получаем ID привычек, отмеченных выполненными сегодня.
    today = date.today().isoformat()
    completed_res = await db.execute(
        select(HabitDone.habit_id).where(
            HabitDone.user_id == user.id,
            HabitDone.completed_on == today,
        )
    )
    completed_ids = set(completed_res.scalars().all())

    results = []
    for habit in habits_all:
        results.append({
            "id": habit.id,
            "name": habit.name,
            "description": habit.description,
            "category": habit.category,
            "icon": habit.icon,
            "created_at": habit.created_at,
            "completed_today": habit.id in completed_ids,
        })

    return results


@router.delete('/habits/{habit_id}')
async def delete_habit(habit_id: int, db: AsyncSession = Depends(get_db), credentials=Depends(security.access_token_required)):
    username = credentials.sub

    res = await db.execute(select(UserModel).where(UserModel.username == username))
    user = res.scalars().first()

    if user is None:
        raise HTTPException(status_code=401,detail="Пользователь не найден")

    del_habit = await DeleteHabit(user_id=user.id, habit_id=habit_id, db=db)


    return {"Привычка удалена"}


@router.patch("/habits/{habit_id}")
async def Change_Habit(hab: HabitSchema, habit_id: int, db: AsyncSession = Depends(get_db), credentials=Depends(security.access_token_required)):
    username = credentials.sub

    res = await db.execute(select(UserModel).where(UserModel.username == username))
    user = res.scalars().first()

    if user is None:
        raise HTTPException(status_code=401, detail='Пользователь не найден')

    user_id = user.id



    habit = await ChangeHabit(user_id=user_id, habit_id=habit_id, name=hab.name, description=hab.description, category=hab.category, icon=hab.icon, db=db)

    await db.commit()

    return habit


@router.post('/habits/{habit_id}/toggle')
async def Complete_Habit(habit_id: int, db: AsyncSession = Depends(get_db), credentials=Depends(security.access_token_required)):
    username = credentials.sub

    res = await db.execute(select(UserModel).where(UserModel.username == username))
    user = res.scalars().first()

    if user is None:
        raise HTTPException(status_code=401, detail='Пользователь не найден')

    user_id = user.id

    habit = await CompleteHabit(user_id=user_id, habit_id=habit_id, db=db)
    return habit

@router.get('/me')
async def get_me(credentials=Depends(security.access_token_required)):
    username=credentials.sub

    return {"username":username}

@router.post('/tasks')
async def CreateTask(task_data:TaskSchema,db:AsyncSession=Depends(get_db),credentials=Depends(security.access_token_required)):
    username=credentials.sub

    res=await db.execute(select(UserModel).where(UserModel.username==username))
    result=res.scalars().first()

    if result is None:
        raise HTTPException(status_code=401, detail='Пользователь не найден')
    
    user_id=result.id

    task=await create_task(user_id=user_id,name=task_data.name,db=db)

    return task


@router.get('/tasks')
async def get_tasks(db:AsyncSession=Depends(get_db),credentials=Depends(security.access_token_required)):
    username=credentials.sub

    res=await db.execute(select(UserModel).where(UserModel.username==username))
    user= res.scalars().first()

    if user is None:
        raise HTTPException(status_code=401, detail='Пользователь не найден')


    users_tasks=await db.execute(select(TimeTasks).where(TimeTasks.user_id==user.id))
    tasks=users_tasks.scalars().all()

    return {
        "items":[   
            {
                'id': task.id,
                'name':task.name,
                'created_ad': task.created_at,
            }
            for task in tasks
        ]
    }


@router.patch("/tasks/{task_id}")
async def change_task_name(ts:TaskSchema,task_id:int,db:AsyncSession=Depends(get_db),credentials=Depends(security.access_token_required)):
    username=credentials.sub

    res=await db.execute(select(UserModel).where(UserModel.username==username))
    user=res.scalars().first()




    if user is None:
        raise HTTPException(status_code=401, detail='Пользователь не найден')

    task=await change_name_task(task_id=task_id,user_id=user.id,name=ts.name,db=db)
    db.add(task)
    await db.commit()
    return {"Задача успешно изменена"}



# Годовые цели пользователя
@router.post("/year-goals", status_code=201)
async def create_year_goal(
    goal_data: YearGoalCreateSchema,
    db: AsyncSession = Depends(get_db),
    credentials=Depends(security.access_token_required),
):
    username = credentials.sub
    result = await db.execute(select(UserModel).where(UserModel.username == username))
    user = result.scalars().first()
    if user is None:
        raise HTTPException(status_code=401, detail="Пользователь не найден")

    title = goal_data.title.strip()
    if not title:
        raise HTTPException(status_code=422, detail="Название цели не может быть пустым")

    goal = YearGoal(
        user_id=user.id,
        title=title,
        description=goal_data.description,
        year=goal_data.year,
        is_completed=False,
        created_at=date.today().isoformat(),
    )
    db.add(goal)
    await db.commit()
    await db.refresh(goal)
    return {
        "id": goal.id,
        "title": goal.title,
        "description": goal.description,
        "year": goal.year,
        "is_completed": goal.is_completed,
        "created_at": goal.created_at,
    }


@router.get("/year-goals")
async def get_year_goals(
    year: int | None = None,
    db: AsyncSession = Depends(get_db),
    credentials=Depends(security.access_token_required),
):
    username = credentials.sub
    result = await db.execute(select(UserModel).where(UserModel.username == username))
    user = result.scalars().first()
    if user is None:
        raise HTTPException(status_code=401, detail="Пользователь не найден")

    query = select(YearGoal).where(YearGoal.user_id == user.id)
    if year is not None:
        query = query.where(YearGoal.year == year)
    query = query.order_by(YearGoal.year.desc(), YearGoal.id.desc())
    result = await db.execute(query)
    goals = result.scalars().all()
    return {
        "items": [
            {
                "id": goal.id,
                "title": goal.title,
                "description": goal.description,
                "year": goal.year,
                "is_completed": goal.is_completed,
                "created_at": goal.created_at,
            }
            for goal in goals
        ]
    }


@router.patch("/year-goals/{goal_id}")
async def update_year_goal(
    goal_id: int,
    goal_data: YearGoalUpdateSchema,
    db: AsyncSession = Depends(get_db),
    credentials=Depends(security.access_token_required),
):
    username = credentials.sub
    result = await db.execute(select(UserModel).where(UserModel.username == username))
    user = result.scalars().first()
    if user is None:
        raise HTTPException(status_code=401, detail="Пользователь не найден")

    result = await db.execute(
        select(YearGoal).where(YearGoal.id == goal_id, YearGoal.user_id == user.id)
    )
    goal = result.scalars().first()
    if goal is None:
        raise HTTPException(status_code=404, detail="Цель не найдена")

    changes = goal_data.dict(exclude_unset=True)
    if not changes:
        raise HTTPException(status_code=400, detail="Нет данных для изменения")
    if "title" in changes:
        title = (changes["title"] or "").strip()
        if not title:
            raise HTTPException(status_code=422, detail="Название цели не может быть пустым")
        changes["title"] = title

    for field, value in changes.items():
        setattr(goal, field, value)

    await db.commit()
    await db.refresh(goal)
    return {
        "id": goal.id,
        "title": goal.title,
        "description": goal.description,
        "year": goal.year,
        "is_completed": goal.is_completed,
        "created_at": goal.created_at,
    }


@router.delete("/year-goals/{goal_id}")
async def delete_year_goal(
    goal_id: int,
    db: AsyncSession = Depends(get_db),
    credentials=Depends(security.access_token_required),
):
    username = credentials.sub
    result = await db.execute(select(UserModel).where(UserModel.username == username))
    user = result.scalars().first()
    if user is None:
        raise HTTPException(status_code=401, detail="Пользователь не найден")

    result = await db.execute(
        select(YearGoal).where(YearGoal.id == goal_id, YearGoal.user_id == user.id)
    )
    goal = result.scalars().first()
    if goal is None:
        raise HTTPException(status_code=404, detail="Цель не найдена")

    await db.delete(goal)
    await db.commit()
    return {"message": "Цель удалена"}
