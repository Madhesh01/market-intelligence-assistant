import uuid
from datetime import datetime
from typing import Optional

from sqlalchemy import String, Text, DateTime, func, select, delete as sa_delete
from sqlalchemy import text
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

from config import DATABASE_URL
from models import AnalyzeRequest, Insight

engine = create_async_engine(DATABASE_URL, echo=False)
AsyncSessionLocal = async_sessionmaker(engine, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


class Run(Base):
    __tablename__ = "runs"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    topics: Mapped[list] = mapped_column(JSONB, nullable=False)
    urls: Mapped[list] = mapped_column(JSONB, nullable=False)
    failed_urls: Mapped[list] = mapped_column(JSONB, nullable=True)
    role: Mapped[str] = mapped_column(String(10), nullable=False)
    summary: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    insights: Mapped[list] = mapped_column(JSONB, nullable=False)


async def init_db() -> None:
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        # Migrate existing tables — safe no-op if column already exists
        await conn.execute(
            text("ALTER TABLE runs ADD COLUMN IF NOT EXISTS summary TEXT")
        )


async def save_run(
    request: AnalyzeRequest,
    failed_urls: list[str],
    insights: list[Insight],
    summary: str = "",
) -> Run:
    run = Run(
        topics=request.topics,
        urls=request.urls,
        failed_urls=failed_urls,
        role=request.role,
        summary=summary,
        insights=[i.model_dump() for i in insights],
    )
    async with AsyncSessionLocal() as session:
        session.add(run)
        await session.commit()
        await session.refresh(run)
    return run


async def list_runs() -> list[Run]:
    async with AsyncSessionLocal() as session:
        result = await session.execute(
            select(Run).order_by(Run.created_at.desc())
        )
        return list(result.scalars().all())


async def get_run_by_id(run_id: uuid.UUID) -> Optional[Run]:
    async with AsyncSessionLocal() as session:
        result = await session.execute(select(Run).where(Run.id == run_id))
        return result.scalar_one_or_none()


async def delete_run_by_id(run_id: uuid.UUID) -> bool:
    async with AsyncSessionLocal() as session:
        result = await session.execute(
            sa_delete(Run).where(Run.id == run_id).returning(Run.id)
        )
        await session.commit()
        return result.rowcount > 0
