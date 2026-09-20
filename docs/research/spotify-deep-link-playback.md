# Spotify desktop deep-link playback

## Finding

Spotify desktop deep links are not a reliable command for exact-track playback.
They can open the correct album or track while Spotify resumes or starts the next
track in the surrounding context. Spotify Community reports this exact symptom.

## What Spotify recommends

- Spotify describes `spotify:track:<id>` as a resource URI for locating content.
- Spotify says Spotify URLs can launch the client and navigate to the resource.
- Spotify's content-linking guidance uses web links as the preferred routing path
  on iOS, with the app handling the link when installed.
- Spotify's Play Button is designed to start listening from a website.

Sources:

- [Spotify URIs and IDs](https://developer.spotify.com/documentation/web-api/concepts/spotify-uris-ids)
- [Spotify iOS content linking](https://developer.spotify.com/documentation/ios/tutorials/content-linking)
- [Spotify Play Button](https://newsroom.spotify.com/2018-09-04/how-to-embed-spotifys-play-button/)

## What others report

Spotify Community users report that opening a shared track can play the next
track from the same album. Other reports recommend Spotify URIs for opening the
desktop app, but do not provide a reliable exact-playback fix.

- [Opening a link automatically plays the next song](https://community.spotify.com/t5/Desktop-Windows/Opening-a-link-from-browser-or-search-box-automatically-plays/td-p/5326336)
- [Deep links broken in the desktop app](https://community.spotify.com/t5/Spotify-for-Developers/Bug-Report-Deep-Links-broken-in-Desktop-App/td-p/5748085)

## Reliable alternatives

### Spotify Web API playback

Use OAuth with `user-modify-playback-state`, find the user's desktop device,
and call `PUT /me/player/play` with the exact track URI. Spotify says this
requires Premium and controls the active Spotify device.

Source: [Start or resume playback](https://developer.spotify.com/documentation/web-api/reference/start-a-users-playback)

This is the most reliable exact-track solution, but it adds Spotify login,
token storage, Premium requirements, device selection, and privacy decisions.

### Spotify Play Button

Embed Spotify's official Play Button or open its web-player experience. This
can start the exact track in the browser, but it does not guarantee desktop-app
playback.

Source: [Spotify Play Button](https://newsroom.spotify.com/2018-09-04/how-to-embed-spotifys-play-button/)

### Deep-link experiment

Keep both targets available and test the HTTPS Spotify URL separately from the
custom URI. Spotify documents both forms, but neither promises exact desktop
playback. The app should label this action as opening Spotify, not guarantee
which queue item starts.

## Recommendation

Do not silently replace the current link with undocumented URI suffixes. They
are not supported by Spotify's official documentation and have inconsistent
reports.

For Breezy Piano, test the HTTPS URL as the primary desktop handoff. If the
wrong-track behavior remains, use the current app URI for navigation and offer
Spotify Web API playback as a separate authenticated feature.
