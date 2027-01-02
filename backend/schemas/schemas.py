from pydantic import BaseModel


class UserSchema(BaseModel):
    username:str
    password:str

class HabitSchema(BaseModel):
    name:str
    description:str
    category: str
    icon:str

class TaskSchema(BaseModel):
    name:str






from datetime import date
from pydantic import Field

class YearGoalSchema(BaseModel):
    title:str
    description:str | None
    year:str