"""Current-program sensors for JK EPG."""

from datetime import datetime

from homeassistant.components.sensor import SensorEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from .const import DOMAIN
from .entity import JkEpgEntity

MAX_STATE_LENGTH = 255


def _parse(value: str) -> datetime:
    return datetime.fromisoformat(value)


def _truncate_state(value: str) -> str:
    if len(value) <= MAX_STATE_LENGTH:
        return value
    return f"{value[: MAX_STATE_LENGTH - 3]}..."


async def async_setup_entry(
    hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddConfigEntryEntitiesCallback
) -> None:
    coordinator = hass.data[DOMAIN][entry.entry_id]
    async_add_entities(JkEpgProgramSensor(coordinator, channel["video"]) for channel in coordinator.data["channels"])


class JkEpgProgramSensor(JkEpgEntity, SensorEntity):
    """Current and next program for one channel."""

    def __init__(self, coordinator, video: str) -> None:
        super().__init__(coordinator)
        self._video = video
        channel = self._channel
        self._attr_unique_id = f"jk_epg_{video}"
        self._attr_name = channel["name"] if channel else video
        self._attr_icon = "mdi:television-guide"

    @property
    def _channel(self) -> dict | None:
        if not self.coordinator.data:
            return None
        return next(
            (channel for channel in self.coordinator.data.get("channels", []) if channel["video"] == self._video),
            None,
        )

    @property
    def available(self) -> bool:
        return super().available and self._channel is not None

    def _current_next(self):
        channel = self._channel
        if channel is None:
            return None, None
        now = datetime.now().astimezone()
        programs = sorted(channel["programs"], key=lambda item: item["startAt"])
        current = next((item for item in programs if _parse(item["startAt"]) <= now < _parse(item["endAt"])), None)
        upcoming = next((item for item in programs if _parse(item["startAt"]) > now), None)
        return current, upcoming

    @property
    def native_value(self):
        current, _ = self._current_next()
        return _truncate_state(current["title"]) if current else None

    @property
    def extra_state_attributes(self):
        channel = self._channel
        current, upcoming = self._current_next()
        return {
            "channel": channel["name"] if channel else self._attr_name,
            "video": self._video,
            "full_title": current["title"] if current else None,
            "start_at": current["startAt"] if current else None,
            "end_at": current["endAt"] if current else None,
            "genre": current.get("genreName") if current else None,
            "next_program": upcoming["title"] if upcoming else None,
            "next_start_at": upcoming["startAt"] if upcoming else None,
        }
