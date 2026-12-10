## 1.5.0

- **Behaviour change:** when a token is set, port 8077 no longer serves the
  program guide or the status page; open them from the Ingress panel. The API
  is unchanged. Without a token nothing changes.
- Compare tokens in constant time, honour `X-Ingress-Path` only on the Ingress
  server, and parse query flags exactly (`format=text`, `force=1`, `ui=1`).
- Answer `HEAD /api/events` without subscribing to the event stream.
- Fixed the status page missing its station name column header, and escape
  the base path embedded in its script.
- Fixed races between reading a service or logo and replacing it, stale guide
  cache entries after an update, and purged services lingering in the guide
  and metadata.
- `If-None-Match` now uses weak ETag comparison and accepts lists and `*`.
- Out-of-range dates no longer raise `OverflowError`; ARIB logos with 1, 2 or
  4-bit palettes get a palette of the right size.
- Guide: before 4 a.m. "today" means the previous broadcast day; "now" scrolls
  to the current time after switching days; the headers stay aligned after a
  redraw; a slow programme detail no longer overwrites a newer one; the layout
  is redrawn when crossing the narrow-screen breakpoint.

## 1.4.6

- Make the guide much cheaper to serve. EPG data is now parsed in the
  background as soon as it arrives (and for every stored service at start
  up), so a guide request no longer waits for parsing; past programmes kept
  for the retention period are skipped with a binary search instead of
  being scanned, and shared-event lookups no longer index every programme.
  Building a day's guide from 248 services went from 8 s or more during
  EPG capture to about 0.1 s.
- Answer `/api/guide` with an ETag and `304 Not Modified` while nothing has
  changed, and keep the built response, so a reload that finds the same
  data sends no body and the page skips redrawing it.

## 1.4.5

- Stop the guide page from piling up reloads while EPG data is arriving.
  It used to fetch the whole guide again for every update notice, often
  several a second, although one fetch takes seconds and megabytes, so
  unfinished fetches stacked up (and showed as cancelled requests in a
  Cloudflare tunnel's log). Notices now lead to at most one reload every
  30 seconds, never while the previous one is still loading; changing the
  date still loads at once and drops the fetch it replaces. A guide in a
  hidden tab is not reloaded until it is shown again.

## 1.4.4

- Honor `If-None-Match: *` on service uploads, so an instance creating a
  service the add-on did not have yet cannot overwrite one another instance
  created in the meantime. The upload is refused with 412 and the instance
  re-reads, merges and retries as it does for `If-Match`.

## 1.4.3

- Show the station name beside the service ID on the Sync status tab, so a
  row can be read without decoding NID/TSID/SID.

## 1.4.2

- Show the times on the Sync status tab in the time zone of whoever is
  reading it, rather than the UTC the store keeps them in.
- Show the capture reports on the Sync status tab itself. They were only on
  the plain status page for browsers without JavaScript.

## 1.4.1

- Keep the channel counts a runner reports and show them on the Sync status
  tab, so a capture that covered part of a tuner's channels says so.

## 1.4.0

- Accept capture reports from a runner that drives TVTest's command line EPG
  capture (`POST /api/runner-status`), and show the latest round per runner on
  the Sync status tab: which tuner was captured, how it ended and how long it
  took.

## 1.3.2

- Remember the guide height along with the other display settings.
- Mark the add-on stable.

## 1.3.1

- Remember the broadcast network, service and genre filters, so the guide opens
  the way it was left. The choice is kept in the browser, per device.

## 1.3.0

- Add a genre filter to the program guide. Pick any number of genres and the
  programs that do not match fade into the background, so the ones that do
  stand out without losing the shape of the schedule around them.

## 1.2.0

- Show the channel logo in front of each station name in the program guide.
- Accept logos uploaded by an updated TVTest and hand them to the browser as
  ordinary PNGs. ARIB carries them as indexed PNGs with no palette, so the
  add-on inserts the 128 colour palette the standard defines.
- Prefer logo type 5 (64x36), the only type advanced BS broadcasts.

## 1.1.5

- Decide which sub channels are simulcasts from the EIT event sharing
  descriptor instead of the channel name. BS Nittele and BS-TBS name their sub
  channels exactly like the base service, so the guide dropped the ones that
  carry their own programs.

## 1.1.4

- Show only the main services by default, hiding one-seg, data broadcast and
  sub channels that repeat the name of the service beside them. Switch the new
  **Services** filter to **All** to see every service again.
- Name services that never reach a TVTest channel list, such as data broadcast
  services, after the base service on their transport stream.

## 1.1.3

- Classify Advanced BS network ID `0x000B` as BS so 4K/8K services no longer
  appear under terrestrial services.
- Classify SKY PerfecTV! Premium network ID `0x000A` as other, while keeping
  network IDs `0x0006` and `0x0007` under CS.
- Correct persisted metadata written by older clients when it is loaded.

## 1.1.2

- Add instant program-guide filtering for terrestrial, BS, CS and other
  broadcast networks.
- Accept TVTest's network classification in channel metadata while retaining a
  compatible fallback for older clients.

## 1.1.1

- Align program text to the top of each card.
- Expand timeline intervals containing short programs so every program keeps at
  least one readable title row without breaking alignment across services.

## 1.1.0

- Add a TVTest-style web program guide with day navigation, genre colours,
  event details, zoom controls and live updates.
- Decode the portable service blobs into a cached, read-only guide API while
  keeping the original bytes authoritative for synchronization.
- Accept and persist channel names and ordering uploaded by updated TVTest
  clients.

## 1.0.0

Initial release.

- Relays EPG between TVTest instances one service at a time, over HTTP with
  Server-Sent Events for update notices.
- Stores each service as opaque bytes and reads only the 32-byte header, so the
  add-on needs no knowledge of ARIB event information.
- Status page over Ingress, updating live as instances push.
- Optional token, and deletion of services that stop being updated.
