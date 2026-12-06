"""
Shared Pydantic models and field constraints.

Request validation lives here when more than one router needs it. Validation in
these models is a server-side guarantee; the matching HTML attributes are only a
first line of feedback for the user.
"""
from typing import Literal, Annotated
from datetime import date
import re
from pydantic import BaseModel, Field, ConfigDict, StringConstraints, field_validator


Skill = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
# A link's label is optional so a student can paste a bare URL.
LinkLabel = Annotated[str, StringConstraints(strip_whitespace=True, max_length=40)]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Link(Input):
    """One optional personal link shown on the student's profile."""

    label: LinkLabel = ""
    url: str = Field(default="", max_length=300)


class Profile(Input):
    name: str = Field(min_length=2, max_length=100)
    course: str = ""
    year: str = ""
    skills: list[Skill] = Field(default_factory=list, max_length=100)
    interests: str = ""
    role: str = ""
    availability: str = ""
    bio: str = Field(default="", max_length=2000)
    portfolio: str = Field(default="", max_length=2000)
    # Optional personal links: website, GitHub, LinkedIn, or anything else.
    # Stored as a list rather than fixed columns because students show very
    # different sets of links. Blank entries are dropped before saving.
    links: list[Link] = Field(default_factory=list, max_length=10)
    # Whether the student wants to be shown as open to new projects. Defaults
    # to True so existing profiles keep behaving exactly as they did before the
    # field existed, and so a profile saved without it is not silently hidden.
    open_to_projects: bool = True


class Post(Input):
    title: str = Field(min_length=1, max_length=160)
    description: str = Field(min_length=1, max_length=10000)
    category: str = Field(min_length=1, max_length=80)
    skills: list[Skill] = Field(default_factory=list, max_length=50)
    intent: Literal["activity", "learning", "teaching", "want-to-learn"] = "activity"
    recommendation_use: bool = True
    visibility: Literal["campus", "private"] = "campus"
    url: str = Field(default="", max_length=2000)
    date: str = ""

    @field_validator("date")
    @classmethod
    def valid_date(cls, value):
        if value:
            if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
                raise ValueError("Date must use YYYY-MM-DD")
            date.fromisoformat(value)
        return value

    featured: bool = False
    status: Literal["In progress", "Completed"] | None = None


class Role(Input):
    name: str = Field(min_length=1, max_length=100)
    required_skills: list[Skill] = Field(default_factory=list, max_length=50)
    desired_skills: list[Skill] = Field(default_factory=list, max_length=50)
    vacancies: int = Field(default=1, ge=1, le=30)


class Project(Input):
    title: str = Field(min_length=1, max_length=160)
    summary: str = Field(min_length=1, max_length=10000)
    category: str = Field(min_length=1, max_length=80)
    skills: list[Skill] = Field(default_factory=list, max_length=100)
    capacity: int = Field(ge=2, le=30)
    roles: list[Role] = Field(min_length=1, max_length=20)
    availability: str = ""
    level: str = "Beginners welcome"
    url: str = Field(default="", max_length=300)


class Application(Input):
    role: str = Field(min_length=1, max_length=100)
    note: str = Field(min_length=1, max_length=2000)


class Invitation(Input):
    recipient_id: int = Field(ge=1)
    role: str = Field(min_length=1, max_length=100)
    message: str = Field(min_length=1, max_length=2000)


class Decision(Input):
    status: str


class Exchange(Input):
    kind: Literal["Offering", "Requesting"]
    skill: str = Field(min_length=1, max_length=100)
    description: str = Field(min_length=1, max_length=2000)
    availability: str = Field(min_length=1, max_length=100)


class Message(Input):
    message: str = Field(min_length=1, max_length=2000)


class Workshop(Input):
    title: str = Field(min_length=1, max_length=160)
    date: str

    @field_validator("date")
    @classmethod
    def valid_date(cls, value):
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
            raise ValueError("Date must use YYYY-MM-DD")
        date.fromisoformat(value)
        return value

    skills: list[Skill] = Field(default_factory=list, max_length=50)
    location: str = Field(default="", max_length=500)
    description: str = Field(default="", max_length=5000)


class Contribution(Input):
    user_id: int = Field(ge=1)
    role: str = Field(min_length=1, max_length=100)
    contribution: str = Field(min_length=1, max_length=3000)


class Completion(Input):
    completed_on: str

    @field_validator("completed_on")
    @classmethod
    def valid_date(cls, value):
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
            raise ValueError("Date must use YYYY-MM-DD")
        date.fromisoformat(value)
        return value

    members: list[Contribution] = Field(min_length=1, max_length=30)


class Review(Input):
    skill: str
    revision: str
    status: Literal["Accepted", "Dismissed"]
    destination: Literal["learning", "teaching", "interest"]
    reviewed_skill: str
