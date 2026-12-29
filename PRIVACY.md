# LittlePlay Privacy Policy

**Effective date:** December 29, 2026

LittlePlay is an Android app for phones, tablets, and TV, developed by
Danilo Zabala II. This policy explains how LittlePlay handles information
when a parent uses the app.

## Information the app handles

LittlePlay's standard setup works without a LittlePlay account. Optional Google sign-in saves watch and break durations and the parent's
selected YouTube videos and playlists (their IDs, titles and thumbnail links)
to Supabase under the parent's account ID. YouTube sign-in and
playback positions stay on the device. Signing out stops backups and keeps local settings. Deleting
the LittlePlay account under Parent Settings → Settings backup removes the
hosted backup. The Wi-Fi remote can display a temporary Google pairing
code while Parent Settings is open on TV.

When the app
offers parent account enrollment, parents can use Google to sign in for
trials and subscriptions.

The app stores the following information locally on the device:

- timer settings, deadlines, and playback positions;
- the parent's selected YouTube videos and playlists; and
- if the parent connects YouTube, Google OAuth tokens.

When a parent connects YouTube, LittlePlay requests read-only access to the
parent's YouTube playlists and subscriptions. The app sends OAuth requests,
YouTube Data API requests, and video playback requests directly to Google and
YouTube. Google and YouTube process those requests under their own privacy
policies. The embedded YouTube player may display ads and may collect device,
network, account, and playback information as described by Google.
LittlePlay uses YouTube's Privacy Enhanced Mode for all embedded videos.
This does not prevent every form of collection or advertising by YouTube.
YouTube's handling of information is described in the
[Google Privacy Policy](https://policies.google.com/privacy).

LittlePlay also offers an optional phone-link page over the local Wi-Fi
network. Links entered there are sent directly from the browser to the
device running LittlePlay and stored on that device. They are included in the
settings backup only if a parent has signed in with Google.

LittlePlay checks for a newer version with Google Play, or on TV with
LittlePlay's Supabase service. This check sends no account or settings.

## Local reminders

On Android phones and tablets, LittlePlay shows quiet reminders after three
and ten days of inactivity if notifications are allowed. After timer setup,
Android 13 and later asks once whether to allow notifications. If they are
not allowed, LittlePlay sends none. Earlier Android versions allow
notifications by default. You can turn them off at any time in Android's
notification settings for LittlePlay. LittlePlay stores the last app visit
and scheduling information on the device. It does not use a server, push
notification tokens, or an account to deliver reminders. Opening a reminder
opens LittlePlay normally; it does not start a video or skip a break.
Because reminders are not restricted to a parent’s device user, a child may
see them or answer the permission request.

## Collection, sharing, and sale

When a parent enrolls, Supabase stores the Google account identifier and
profile information used to sign in, trial dates, and verified subscription
status. Google Play processes payments. LittlePlay sends purchase tokens to
Google Play to verify access and does not receive payment card details.
LittlePlay does not sell or rent personal information and contains no
developer-operated analytics or advertising SDK. Google and YouTube process
data used for sign-in, billing, YouTube connection, catalog, and playback.

## Optional usage sharing

Usage sharing is off by default. Where offered, a parent can turn it on for
this device in timer setup or Parent Settings. The app sends counts of
button actions (including which built-in show buttons were selected), broad
categories of shows added, saved timer lengths and foreground timer use to
Supabase. Other channel choices share a generic counter. Timer minutes can
include pauses and buffering. We do not measure playback time by video. Counts include activity during child use.
Counts include reminders allowed and opened if usage sharing is on.
They exclude reminder schedules, last-visit times, YouTube IDs, custom titles,
URLs, account IDs and device IDs.
The service receives network information such as an IP address when the
device connects. LittlePlay uses these counts to improve controls, timer
defaults and show selection.

The device queues counts for up to seven UTC days of uploads. Supabase
keeps random batch receipts for 14 days to prevent duplicate counting
and daily totals for 90 days. The team reviews grouped totals in private reports. Sharing is independent of sign-in. Choose **Usage sharing on →
Stop sharing** to clear unsent counts and stop future uploads. Counts
already combined with other devices cannot be removed individually.

## Security and retention

Google OAuth tokens are stored using Android secure storage. Other app
settings are stored in the app's private local storage. Data remains on the
device until the user removes it, disconnects YouTube where available, clears the
app's data, or uninstalls the app.

Parents can delete their LittlePlay account from **Parent Settings → Account &
plan → Delete account**. Account deletion removes the hosted account and
linked purchase records. LittlePlay retains a one-way identifier derived
from the Google account and the original trial dates to enforce one trial per
account. Cancel a recurring subscription in Google Play to stop future
charges. Parents can also contact the developer below to request deletion.

## Children

LittlePlay is a parent-configured timer and content-selection tool. Parents select initial content and supervise children. YouTube may process
information during playback, as described above. YouTube controls, links and
related content may allow browsing outside the parent-selected list. LittlePlay
is not a device-wide content filter. Optional usage sharing includes child interactions only after a parent opts in.

## Your choices

A parent can avoid connecting a Google account and use manually entered
YouTube links instead. Clearing LittlePlay's app data or uninstalling the app
removes locally stored settings and credentials. Google account access can
also be revoked from the [Google Account permissions page](https://security.google.com/settings/security/permissions).
LittlePlay uses YouTube API Services; its [Terms of Use](TERMS.md) incorporate
the [YouTube Terms of Service](https://www.youtube.com/t/terms).

## Changes

Material changes to this policy will be posted at this URL with a new
effective date.

## Contact

For privacy questions, contact:

Danilo Zabala II  
dczii@live.com
