# LittlePlay Privacy Policy

**Effective date:** October 25, 2026

LittlePlay is an Android app for phones, tablets, and TV, developed by
Danilo Zabala II. This policy explains how LittlePlay handles information
when a parent uses the app.

## Information the app handles

LittlePlay's standard setup works without a LittlePlay account. Optional Google sign-in saves watch and break durations and the parent's
selected YouTube videos and playlists (their IDs, titles and thumbnail links)
to Supabase under the parent's account ID. The PIN, YouTube sign-in and
playback positions stay on the device. Signing out stops backups and keeps local settings. Deleting
the LittlePlay account under Parent Settings → Settings backup removes the
hosted backup. The Wi-Fi remote can display a temporary Google pairing
code while Parent Settings is open on TV.

When the app
offers parent account enrollment, parents can use Google to sign in for
trials and subscriptions.

The app stores the following information locally on the device:

- timer settings, deadlines, and playback positions;
- a salted verifier for the parent PIN (not the PIN itself);
- the parent's selected YouTube videos and playlists; and
- if the parent connects YouTube, Google OAuth tokens.

When a parent connects YouTube, LittlePlay requests read-only access to the
parent's YouTube playlists and subscriptions. The app sends OAuth requests,
YouTube Data API requests, and video playback requests directly to Google and
YouTube. Google and YouTube process those requests under their own privacy
policies. The embedded YouTube player may display ads and may collect device,
network, account, and playback information as described by Google.
LittlePlay uses YouTube's Privacy Enhanced Mode so playback views and ads are
not used for personalization.

LittlePlay also offers an optional phone-link page over the local Wi-Fi
network. Links entered there are sent directly from the browser to the
device running LittlePlay and stored on that device. They are included in the
settings backup only if a parent has signed in with Google.

LittlePlay checks for a newer version with Google Play, or on TV with
LittlePlay's Supabase service. This check sends no account or settings.

## Collection, sharing, and sale

When a parent enrolls, Supabase stores the Google account identifier and
profile information used to sign in, trial dates, and verified subscription
status. Google Play processes payments. LittlePlay sends purchase tokens to
Google Play to verify access and does not receive payment card details.
LittlePlay does not sell or rent personal information and contains no
developer-operated analytics or advertising SDK. Google and YouTube process
data used for sign-in, billing, YouTube connection, catalog, and playback.

## Optional usage sharing in pilot builds

Usage sharing is off by default. Where offered, a parent can enable it on
this device in timer setup or Parent Settings. The app sends counts of
button actions, broad categories of shows added, saved timer lengths and
foreground timer use to Supabase. Counts include activity during child use.
They exclude video identifiers, titles, PINs, account IDs and device IDs.
The service receives network information such as an IP address when the
device connects. LittlePlay uses these counts to improve controls, timer
defaults and show selection.

The device queues counts for up to seven UTC days of uploads. Supabase
keeps random batch receipts for 14 days to prevent duplicate counting
and daily totals for 90 days. The team uses Metabase to review grouped
totals. Sharing is independent of sign-in. Choose **Usage sharing on →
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

LittlePlay is a parent-configured timer and content-selection tool. The
developer does not knowingly collect personal information from children.
Parents control the connected Google account and the content available in
the app.

## Your choices

A parent can avoid connecting a Google account and use manually entered
YouTube links instead. Clearing LittlePlay's app data or uninstalling the app
removes locally stored settings and credentials. Google account access can
also be revoked from the Google Account permissions page.

## Changes

Material changes to this policy will be posted at this URL with a new
effective date.

## Contact

For privacy questions, contact:

Danilo Zabala II  
dczii@live.com
