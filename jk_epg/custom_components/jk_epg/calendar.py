"""Read-only EPG calendar for Home Assistant."""

import asyncio
from datetime import timedelta

from homeassistant.components.calendar import CalendarEntity, CalendarEvent
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback
from homeassistant.util import dt as dt_util

from .const import DOMAIN
from .entity import JkEpgEntity

MAX_CONCURRENT_DAY_FETCHES = 4


async def async_setup_entry(
    hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddConfigEntryEntitiesCallback
) -> None:
    async_add_entities([JkEpgCalendar(hass.data[DOMAIN][entry.entry_id])])


class JkEpgCalendar(JkEpgEntity, CalendarEntity):
    """Calendar containing programs from every channel."""

    _attr_name = "番組表"
    _attr_unique_id = "jk_epg_calendar"
    _attr_icon = "mdi:calendar-blank-multiple"
    _attr_initial_color = "#22d3ee"

    @staticmethod
    def _events(data: dict | None) -> list[CalendarEvent]:
        if not data:
            return []
        result: list[CalendarEvent] = []
        for channel in data.get("channels", []):
            for program in channel.get("programs", []):
                start = dt_util.parse_datetime(program.get("startAt", ""))
                end = dt_util.parse_datetime(program.get("endAt", ""))
                if start is None or end is None or end < start:
                    continue
                result.append(
                    CalendarEvent(
                        start=start,
                        end=end,
                        summary=program["title"],
                        description=program.get("genreName") or program.get("source"),
                        location=channel["name"],
                        uid=f"{channel['video']}:{program['startAt']}",
                    )
                )
        return sorted(result, key=lambda event: event.start)

    def _broadcast_tzinfo(self):
        if self.coordinator.data:
            start_at = dt_util.parse_datetime(self.coordinator.data.get("startAt", ""))
            if start_at is not None and start_at.tzinfo is not None:
                return start_at.tzinfo
        return dt_util.DEFAULT_TIME_ZONE

    @property
    def event(self) -> CalendarEvent | None:
        if not self.coordinator.data:
            return None
        now = dt_util.now()
        return next((event for event in self._events(self.coordinator.data) if event.end > now), None)

    async def async_get_events(self, hass, start_date, end_date) -> list[CalendarEvent]:
        tz = self._broadcast_tzinfo()
        local_start = start_date.astimezone(tz)
        local_end = end_date.astimezone(tz)
        days = []
        day = (local_start - timedelta(days=1)).date()
        end_day = local_end.date()
        while day <= end_day:
            days.append(day)
            day += timedelta(days=1)

        semaphore = asyncio.Semaphore(MAX_CONCURRENT_DAY_FETCHES)

        async def fetch_day(target_day):
            async with semaphore:
                return await self.coordinator.api.schedule(target_day)

        results = await asyncio.gather(*(fetch_day(d) for d in days))
        events: dict[str, CalendarEvent] = {}
        for data in results:
            for event in self._events(data):
                if event.end > start_date and event.start < end_date:
                    events[event.uid] = event
        return sorted(events.values(), key=lambda event: event.start)
