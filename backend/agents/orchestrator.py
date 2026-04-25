from uagents import Agent, Context, Model
import httpx
import os
from dotenv import load_dotenv

load_dotenv("../.env")


class MemoryRequest(Model):
    transcript: str
    userId: str
    photoPublicId: str = ""


class WorldReady(Model):
    joinUrl: str
    memoryId: str
    message: str


BACKEND = "http://localhost:3000"

orchestrator = Agent(
    name="MemoryOrchestratorAgent",
    seed="memoryquest_orchestrator_seed_lahacks2026",
    port=8000,
    endpoint=[f"http://{os.getenv('VULTR_IP', '')}:8000/submit"],
)


@orchestrator.on_message(model=MemoryRequest)
async def handle(ctx: Context, sender: str, msg: MemoryRequest):
    ctx.logger.info(f"Received memory request from {sender}")
    async with httpx.AsyncClient() as client:
        r1 = await client.post(
            f"{BACKEND}/memory/transcribe",
            json={
                "transcript": msg.transcript,
                "userId": msg.userId,
                "photoPublicId": msg.photoPublicId,
            },
        )
        r1.raise_for_status()
        memory_id = r1.json()["memoryId"]

        r2 = await client.post(
            f"{BACKEND}/memory/generate-world",
            json={"memoryId": memory_id},
            timeout=60.0,
        )
        r2.raise_for_status()
        data = r2.json()

    await ctx.send(
        sender,
        WorldReady(
            joinUrl=data.get("joinUrl", ""),
            memoryId=str(memory_id),
            message="Your memory world is ready. Tap the link to enter.",
        ),
    )


if __name__ == "__main__":
    orchestrator.run()
