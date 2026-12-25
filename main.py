import asyncio
import secrets
import sqlite3
from pathlib import Path

from astrbot.api import logger
from astrbot.api.star import Star, StarTools, Context
from astrbot.api.web import request, json_response
from .archive import Archive, IncompatibleSource

NAME = "astrbot_plugin_eternal_galaxy"


SOURCE_ID = "astrbot_plugin_memory_companion"


class EternalGalaxy(Star):
    def __init__(self, context: Context, config=None):
        super().__init__(context)
        self.context = context
        config = config or {}
        self.title = str(config.get("star_title") or "").strip()[:8]
        try:
            self.interval = min(3600, max(15, int(config.get("sync_interval", 30))))
        except (ValueError, TypeError, OverflowError):
            self.interval = 30
        self.status = "checking"
        self.running = False
        self.online = False
        self.task = None
        self.token = secrets.token_urlsafe(32)

    async def initialize(self):
        folder = Path(StarTools.get_data_dir(NAME))
        # Discover the sibling store without creating a missing plugin directory.
        source = folder.parent / SOURCE_ID / "memory_companion.db"
        self.store = await asyncio.to_thread(Archive, source, folder / "galaxy.db")
        self.running = True
        self.context.register_web_api(f"/{NAME}/page/galaxy", self.handle, ["POST"], "永恒星河 · 管理员视图")
        self.task = asyncio.create_task(self.watch())

    async def refresh(self):
        try:
            await asyncio.to_thread(self.store.sync)
            status = "ready"
        except FileNotFoundError:
            status = "missing"
        except IncompatibleSource:
            status = "incompatible"
        except (OSError, sqlite3.Error):
            status = "unavailable"
        except Exception:
            status = "failed"
        if status != self.status:
            log = logger.info if status == "ready" else logger.warning
            log("永恒星河 · 记忆库状态 %s，自动检测间隔 %s 秒", status, self.interval)
        self.status = status
        self.online = status == "ready"

    async def watch(self):
        while self.running:
            await self.refresh()
            await asyncio.sleep(self.interval)

    async def terminate(self):
        self.running = False
        if self.task:
            self.task.cancel()
            await asyncio.gather(self.task, return_exceptions=True)
        routes = self.context.registered_web_apis
        routes[:] = [r for r in routes if r[1] != self.handle]

    @staticmethod
    def reply(data=None, error=None):
        return json_response({"status": "error" if error else "ok", "message": error or "", "data": data},
                             headers={"Cache-Control": "no-store"})

    async def handle(self):
        expected = self.context.get_config().get("dashboard", {}).get("username")
        if not self.running or not expected or request.username != expected:
            return self.reply(error="仅限已登录的 AstrBot 面板管理员")
        args = await request.json()
        if not isinstance(args, dict):
            return self.reply(error="请求格式错误")
        op = args.get("op")
        key = str(args.get("id", ""))
        if op == "list":
            data = await asyncio.to_thread(self.store.list_stars, str(args.get("q", ""))[:120])
            return self.reply({**data, "online": self.online, "source_status": self.status,
                               "title": self.title, "interval": self.interval})
        if op == "detail":
            item = await asyncio.to_thread(self.store.detail, key)
            if item:
                return self.reply({**item, "token": self.token})
            return self.reply(error="这颗星已不可用")
        if op == "forget" and args.get("token") == self.token and args.get("confirm") == key:
            return self.reply({"removed": await asyncio.to_thread(self.store.forget, key)})
        return self.reply(error="操作无效，请重新打开星辰")
