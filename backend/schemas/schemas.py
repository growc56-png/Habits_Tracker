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


class YearGoalCreateSchema(BaseModel):
    title: str = Field(min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=1000)
    year: int = Field(default_factory=lambda: date.today().year, ge=2000, le=2100)


class YearGoalUpdateSchema(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=1000)
    year: int | None = Field(default=None, ge=2000, le=2100)
    is_completed: bool | None = None
