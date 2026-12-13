import re
from datetime import date
from typing import Annotated, Literal
from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    EmailStr,
    field_validator,
    model_validator,
    HttpUrl,
    TypeAdapter,
    SecretStr,
)
from .db import today


class Form(BaseModel):
    model_config = ConfigDict(
        extra="forbid", str_strip_whitespace=True, str_max_length=1500
    )


Label = Annotated[str, Field(min_length=1, max_length=120)]
Money = Annotated[int, Field(ge=0, le=1_000_000_000, strict=True)]
Method = Literal["Cash", "UPI", "Card", "Transfer", "Other"]


class Login(BaseModel):
    email: str = Field(max_length=254)
    password: SecretStr = Field(max_length=256)


class Password(BaseModel):
    current: SecretStr = Field(max_length=256)
    new: SecretStr = Field(min_length=12, max_length=256)


class Settings(Form):
    name: Label
    email: EmailStr
    college: Label
    year: Label
    logo: str = ""
    currency: Literal["INR", "USD", "EUR", "GBP"]
    budget: int = Field(ge=0, le=1000)
    batch: int = Field(ge=1, le=10)

    @field_validator("logo")
    @classmethod
    def https(cls, v):
        if v and TypeAdapter(HttpUrl).validate_python(v).scheme != "https":
            raise ValueError("Enter an HTTPS logo URL")
        return v


class StudentForm(Form):
    code: Label
    name: Label
    email: EmailStr | None = None
    phone: str | None = None
    department: str = Field(default="", max_length=100)
    year: str = Field(default="", max_length=40)
    semester: str = Field(default="", max_length=40)
    interests: str = Field(default="", max_length=300)
    previous: str = Field(default="", max_length=300)
    consent: bool = False
    notes: str = ""

    @field_validator("code")
    @classmethod
    def code_key(cls, v):
        return v.upper()

    @field_validator("email", "phone", mode="before")
    @classmethod
    def normalize(cls, v, info):
        if v is not None and not isinstance(v, str):
            raise ValueError("Use a text value")
        if not v or not v.strip():
            return None
        if info.field_name == "email":
            return v.strip().lower()
        v = re.sub(r"[\s()+-]", "", v)
        if not re.fullmatch("[0-9]{7,15}", v):
            raise ValueError("Use 7 to 15 phone digits")
        return v


class CourseForm(Form):
    name: Label
    category: str = ""
    description: str = ""
    fee: Money
    duration: str = ""
    eligibility: str = ""
    instructor: str = ""
    start: date | None = None
    end: date | None = None
    deadline: date | None = None
    capacity: int = Field(gt=0, le=1000000)
    status: Literal["Active", "Upcoming", "Closed"]

    @model_validator(mode="after")
    def sequence(self):
        if self.end and any(x and x > self.end for x in (self.start, self.deadline)):
            raise ValueError("Check course dates")
        return self


class Pair(Form):
    student_id: int
    course_id: int


class EnquiryForm(Pair):
    opened: date
    source: Label
    status: Literal[
        "New",
        "Contacted",
        "Interested",
        "Follow-up later",
        "No response",
        "Not interested",
    ]
    last_contact: date | None = None
    follow_up: date | None = None
    notes: str = ""

    @model_validator(mode="after")
    def sequence(self):
        if (
            self.opened > today()
            or (self.last_contact and not self.opened <= self.last_contact <= today())
            or (self.follow_up and self.follow_up < (self.last_contact or self.opened))
        ):
            raise ValueError("Check enquiry and contact dates")
        return self


class Register(Pair):
    date_joined: date
    expected_fee: Money
    discount: Money = 0
    paid: Money = 0
    method: Method = "Cash"
    remarks: str = ""
    enquiry_id: int | None = None


class EditRegistration(Form):
    status: Literal["Active", "Completed", "Cancelled"]
    remarks: str = ""


class Installment(Form):
    method: Method
    amount: Money
    expected_due: Money
