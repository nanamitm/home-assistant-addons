# Changelog

## 0.1.4

- Fixed `run.sh` starting under plain `bash`, where the `bashio` helpers it
  calls are not loaded.
- Added `python3` to the image; the chrony configuration renderer needs it.
- Moved chrony's drift, dump and log files to `/data/chrony`, owned by the
  `chrony` user, and carry an existing `/data/chrony.drift` over on upgrade.
- With PPS disabled, the GPS (NMEA) reference clock is now selectable instead of
  being marked `noselect`, and the PPS device path is only validated when PPS is
  enabled. Paths containing `..` are rejected.
- Stop gpsd and chronyd cleanly on SIGTERM, and remove a stale chronyd PID file
  at start-up.

## 0.1.3

- Changed the GPS device option to accept arbitrary device paths, including
  stable `/dev/serial/by-id/...` paths that are not offered by the device
  selector.

## 0.1.2

- Added English and Japanese names and descriptions for every option, which
  the configuration page previously showed as bare keys.

## 0.1.1

- Pinned the base image per architecture with a `build.yaml` instead of
  resolving a multi-arch tag at build time.

## 0.1.0

- Initial experimental gpsd and chrony implementation.
- Support gpsd SHM PPS and direct chrony PPS modes.
