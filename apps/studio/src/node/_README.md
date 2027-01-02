# The studio's Node side

What of the studio runs in Node, never in a page: a city's video page (the studio's `/<city>/preview`, served by
`pnpm studio`) recorded frame by frame into an MP4, from its setup page's Record button (`/<city>/`), or from the
command. What a video shows is the studio's pages' (`../features/video/`); its Node side only records a page, by
its city and its address's query, where `pnpm studio` serves it (`STUDIO_ORIGIN`, or `--origin`). And a video's
thumbnail (`pnpm video:thumbnail`), the studio's thumbnail page
(`/<city>/thumbnail`) taken once; the site's pictures of each city (`pnpm data:pictures`), its picture pages
(`/<city>/picture/<picture>`) taken once each; a page of each drawn in the studio's one Chrome (`chrome/`); and a
recording checked as YouTube streams it (`pnpm video:youtube-check`). What it keeps between runs is in the studio's
`.cache/`, and the videos in its `videos/`, both left out of git and unwatched by its dev server (`vite.config.ts`).

```bash
pnpm studio                                      # the studio; open /kyiv/ to set it up and record it from the page
pnpm video:record kyiv                           # or by the command: into apps/studio/videos/kyiv.mp4
pnpm video:record kyiv --query "video=kyiv-2070" --out kyiv-plan.mp4   # one of its videos, the plan its project names as its ending; a bare name goes in videos/
pnpm video:record kyiv --query "view=2d"         # flat
pnpm video:record kyiv --scale 1                 # 1080p a pixel to a pixel, faster, rather than 4K
pnpm video:record kyiv --size 1080x1920          # its Short, in a tall frame
pnpm video:record kyiv --music ~/Music/calm.mp3  # a track under the page's own sounds
pnpm video:thumbnail kyiv --video kyiv-2070                     # its thumbnail, its project's words: videos/kyiv-kyiv-2070.thumbnail.jpg
pnpm data:pictures kyiv                                          # the site's pictures of it: data/cities/ukraine/kyiv/kyiv.{dark,light}.webp, kyiv.social.jpg
pnpm data:pictures                                               # every listed city's
pnpm video:youtube-check kyiv.mp4 --from 120 --seconds 20       # 20 s of it as YouTube streams it: videos/kyiv.check/
pnpm video:say "Line D runs south."                              # a sentence in the videos' voice: videos/say.wav
```

Its arguments are read in `recorder.utils.ts` (`recordingOf`); its defaults, the command's and the
page's alike, are `recording.constants.ts`'s, which takes nothing of Node's, so the page reads it too.

| Where                              | What                                                                                                                                                                                                                              |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `chrome/chrome.service.ts`         | `StudioChrome`: the Chrome the studio draws its pages in, on a clock only it moves, each frame held until drawn; `launchChrome`, the one installed                                                                                |
| `chrome/chrome.utils.ts`           | Pure, or run in the page: the clock (`installRecordingClock`), a frame drawn once held (`drawnOnceHeld`, `untilDrawn`), how Chrome starts, where the studio is served (`originOf`) and whether it answers                         |
| `chrome/page.types.ts`             | The pages' too: the contract of a page the Chrome draws, on its window (`RecordedWindow`): the Chrome's clock, the page's handle (`PageHandle`), the sounds it asks for (`SoundCue`)                                              |
| `recorder/recorder.service.ts`     | `VideoRecorder`: records one video, in the studio's Chrome                                                                                                                                                                        |
| `recorder/soundtrack.utils.ts`     | Pure, and the page's too: the page's sounds made into one soundtrack, any stretch of it as the whole has it (`soundtrackOf`), the music's levels (`musicOf`), a WAV file (`wavOf`); `soundtrack.constants.ts` its rate and levels |
| `recorder/tool.service.ts`         | `runToEnd`: ffmpeg or ffprobe run to its end, failing with what it said, the one way the Node side runs a tool                                                                                                                    |
| `recorder/statusFile.service.ts`   | `StatusFile`: the one way a recording's status file is written and read                                                                                                                                                           |
| `recorder/cli.ts`                  | `pnpm video:record`: the arguments in, Ctrl+C as a cancel                                                                                                                                                                         |
| `jobs/jobs.service.ts`             | `RecordingJobs`: recordings started from elsewhere (the video page, through the dev server), one at a time                                                                                                                        |
| `jobs/jobs.utils.ts`               | Pure, the page's too: a request checked, the command's arguments for it, whether one runs, a file's range                                                                                                                         |
| `requests/requests.utils.ts`       | The dev server's answers: a web request in (the page's), a web response out: the recorder's state, a sentence said, a city's videos read through the parser, or why not                                                           |
| `requests/recorderPlugin.utils.ts` | `recorderPlugin`: the studio's dev server answering the page's requests, at the routes it gives, as `requests.utils.ts` answers them                                                                                              |
| `thumbnail/thumbnail.service.ts`   | `ThumbnailShooter`: a thumbnail, the studio's thumbnail page taken once drawn, in its Chrome                                                                                                                                      |
| `thumbnail/thumbnail.utils.ts`     | Pure: the arguments, a video the city has not refused before the page would draw it, the page's address                                                                                                                           |
| `thumbnail/thumbnailPage.utils.ts` | Pure, and the page's too: where the thumbnail page is, and what its address asks it to draw                                                                                                                                       |
| `thumbnail/cli.ts`                 | `pnpm video:thumbnail`: the arguments in                                                                                                                                                                                          |
| `pictures/pictures.service.ts`     | `PictureTaker`: a city's pictures, the site's, each the studio's picture page taken once drawn, in its Chrome, and written through the parser                                                                                     |
| `pictures/pictures.utils.ts`       | Pure: the arguments, a city the site lists, where its picture page is (`picturePagePathOf`)                                                                                                                                       |
| `pictures/cli.ts`                  | `pnpm data:pictures`: the arguments in                                                                                                                                                                                            |
| `youtube/check.service.ts`         | `YouTubeChecker`: a recording's copy made as YouTube streams it at 1080p, each frame scored against it                                                                                                                            |
| `youtube/check.utils.ts`           | Pure: the arguments, ffmpeg's for each step, the scores read, the findings and what is said of them                                                                                                                               |
| `youtube/cli.ts`                   | `pnpm video:youtube-check`: the arguments in                                                                                                                                                                                      |
| `voice/voice.service.ts`           | `Voice`: a sentence said in the videos' voice, one at a time whoever asks, kept by its words; `kokoroSpeaker`, the model that says it                                                                                             |
| `voice/voice.utils.ts`             | Pure: a sentence's name in the cache, samples brought to another rate, the sentence a request asks for, the command's arguments                                                                                                   |
| `voice/marks.utils.ts`             | Pure, and the page's too: a sentence's names marked by their sounds, read back into its stretches and phonemes, the sounds the voice has not                                                                                      |
| `voice/cli.ts`                     | `pnpm video:say`: a sentence into a WAV file, to hear before a video says it                                                                                                                                                      |

## The studio's Chrome (`chrome/chrome.service.ts`, `StudioChrome`)

Every page the studio takes a picture of is drawn in one Chrome, the one installed on this machine: each frame of
a video (`VideoRecorder`), a thumbnail's one (`ThumbnailShooter`), each of a city's pictures (`PictureTaker`).

- **A clock only it moves.** The page runs on a clock it installs before any of the page's scripts
  (`installRecordingClock`): its time stands still, and the frames it asks for wait, until the clock is moved on by
  one frame's time (`step`), and each frame is held there until the page says all of it is drawn (`drawnOnceHeld`).
  A slow frame takes longer to take, and comes out as every other does.
- **A page by its handle alone.** It knows a page only by `PageHandle` (`page.types.ts`, the pages' too, each
  page offering its handle through the studio's `useRecordedPage`): loaded until it says it is ready, then a little more
  (`WARM_UP_SECONDS`), started if it plays (a still has nothing to start), drawn, and the sounds it asked for: the
  map answering for the tiles in view, never for motion, which stands still with the clock.
- **Never reloaded.** The page's live connections to the server are answered by nothing, so a file saved under the
  dev server does not reload it; a page that loads again by itself anyway is said, at its next frame, rather than
  left waiting on a page that has started over.
- **Its profile, or a fresh one.** A recording keeps Chrome's profile between runs (the studio's `.cache/`), its
  cache the map's tiles; a thumbnail and the pictures start on a fresh one, thrown away as it closes, which never
  waits for the profile a recording has open.
- **Taken as it is kept.** A frame is taken by Chrome itself (DevTools' `Page.captureScreenshot`), the page's window
  at its scale, in the format asked and at its quality (`FrameFormat`): the recorder's and the thumbnail's JPEG, a
  picture's the format its file is kept in, a WebP written as Chrome encodes it.

## How it records (`recorder.service.ts`, `VideoRecorder`)

- **Frame n at n / fps.** In the studio's Chrome, on its clock: the first frame as the page starts, then, each
  frame, the clock moved on by one frame's time and held until the frame is drawn, the picture taken and handed
  to ffmpeg. A slow frame makes the recording slower, never the video uneven.
- **A rehearsal first.** The page plays through once with no frame taken, so every tile the camera will
  look at is in Chrome's cache; the clock moves the same way both times, so the take finds them there.
  Chrome's profile is kept between recordings (the studio's `.cache/`), so a city recorded again
  finds them already.
- **As sharp as a Retina screen.** The page is laid out at its size (`--size`, 1920 × 1080) and drawn
  at twice it (`--scale 2`, Chrome's device pixels), so the video is 4K and shows the page as a Retina
  screen does, its text and lines as fine; `--scale 1` draws a pixel to a pixel, faster.
- **Its rules, shared with the page.** `recording.constants.ts` and `recording.utils.ts` take nothing of
  Node's, so the studio's setup page reads them too: the defaults, the largest side, the longest a video runs
  (an hour, only a runaway's stop: a video ends itself, its length known only as it plays), where a
  city's video is (`videoPagePathOf`), and that a side is even (`isEvenSide`), as the video is encoded:
  the command and a request both refuse an odd one. What a page takes of the Node side at run time is only
  these, the soundtrack's (`soundtrack.constants.ts`, `soundtrack.utils.ts`, below), `jobs.utils.ts`,
  `marks.utils.ts` and the thumbnail page's address (`thumbnailPage.utils.ts`), and they take only one another
  (`house/browser-imports`):
  the browser has nothing of Node's, and a page that imports it stops as it starts.
- **HD's colour.** ffmpeg writes BT.709, video range, and says so in the file (`ffmpegArgsOf`): a JPEG's
  own colour, kept, is full range by an older standard, which players guess at, many wrongly.
- **Nothing lost.** The video is written beside its file, hidden (`videos/.kyiv.mp4`), and takes its
  name only once whole: a video already of that name stays until a finished one replaces it, never lost
  to one cancelled or failed.
- **Its sound, the page's.** Once the take is over the page says every sound it asked for
  (`PageHandle.sounds`): each a tone, its partials and envelope said as data (rising, held if it
  says for how long, `holdMs`, dying away), as loud as it is to be heard (`SoundCue.loudness`, dB,
  A-weighted), from a time on its clock. The recorder plays each at the gain that makes it so, from its
  partials as the ear hears each (`gainOf`, `aWeightOf`): a low note played louder than a high one asked
  alike, as the ear hears it quieter. The recorder makes them into one soundtrack (`soundtrack.utils.ts`): each tone
  synthesised, summed and softly limited, each at its time on the page's clock, as the frames are, the first
  the page as it starts. Any stretch of it is made alone as the whole has it, sample for sample (`soundtrackOf`
  given the stretch: each tone's phase worked out where the stretch finds it, the words' ducking over every
  sentence), so the setup page plays the same soundtrack, a stretch at a time, as it plays the video
  (`SoundPlayer`, the studio's), and nothing in it is Node's. ffmpeg then lays it beside the picture, in both
  channels at a share each that keeps its power (`STEREO_SHARE`, -3 dB, as the page plays it), in floats, the
  encoder's own, so the soundtrack's 16 bits are rounded no further, the picture copied as it is, with music under it if `--music` names a track: looped for as long as the video, faded in
  and out (`muxArgsOf`), at the level the page asks for (`MusicCue`, a share of the track's own, from a
  time until the next, reached over `MUSIC_RAMP_MS`, `musicOf`), or `MUSIC_GAIN` throughout for a page
  that asks for none; the page asks by the part it plays, and the recorder knows nothing of what a part is. A page that asks for no sound, and no music, makes a
  video without sound. What a sound is, and when, is the page's: the recorder knows only tones, words
  and levels.
- **Its words, the page's, in the videos' voice.** A page may ask for a sentence to be said
  (`SpokenCue`) as it asks for a tone: its words, from a time, as loud as heard on average (`levelOf`). The
  recorder says each in the videos' voice (`Voice`, below) and lays it in at that loudness; the page's
  tones are lowered 10 dB while it is said (`VOICE_DUCK`, `duckOf`), going down a quarter of a second
  before the words and coming back as long after, staying down between sentences closer than that. The
  music stays at the level the page asked for, which a page that speaks holds low under all its words
  rather than moving with each: written beside the soundtrack, a share of it sample by sample, which
  ffmpeg multiplies the music by.
- **Saying how it goes.** With `--status <file>` it writes how far it has got (`RecordingStatus`:
  starting, rehearsing, recording, encoding; done, failed or cancelled) to that file as it goes.
- **Cancelled** by Ctrl+C (or a stop signal): at the next frame, Chrome closed, ffmpeg killed, nothing written.

## The videos' voice (`voice/voice.service.ts`, `Voice`)

- **Kokoro, here.** An open model of speech (82 million parameters, Apache 2.0: a video needs no credit
  for it), its ONNX build run on the CPU by Transformers.js (`kokoro-js`), in its voice `af_heart`
  (`VOICE`). No account, nothing sent anywhere: the model is fetched once (some 300 MB) into
  `.cache/models/`, and loaded only when a sentence is first asked, so a video with nothing said never
  loads it.
- **Said once, then kept.** Each sentence said is kept at the soundtrack's rate in `.cache/voice/`, by its
  words and the voice (`clipNameOf`), so a video recorded again says it the same, at once: an
  11-second sentence takes some 3 s to say, 0.1 s to take as kept. A sentence changed, or the voice, is
  said again. Sentences are said one at a time, whoever asks (`clipOf`, `clipsOf`), as the model says one at
  once, a sentence its model failed to say leaving the next to be said all the same; a page asks for each
  said (`POST`, through the dev server: `voiceAnswerOf`), its samples as kept (`application/octet-stream`),
  which say how long it takes, so the page plays long enough to say them, and which the setup page plays;
  each sentence is kept by the time the recording says it.
- **Names by their sounds.** The voice reads English, and reads a city's names as English would
  ("Gocław" as "Gah-claw"). A sentence may give a name's sounds, as Kokoro writes them:
  `[Gocław](/ɡˈɔtswɑf/)`, in the voice's own phonemes (`SOUNDS_MARK`; `markedOf` marks a sentence's
  names from the pronunciations a city's videos share, `CityVideos.pronunciations`). The rest of the sentence is read into phonemes as the model's
  own `generate` reads it (kokoro-js's `phonemize`, exported by a patch, `patches/`), the names put in as
  given, and the whole said from them (`phonemesOf`). A sound the voice has not is refused, saying
  which (`unknownSoundsOf`), rather than left out unsaid. The marks' rules (`marks.constants.ts`, `marks.utils.ts`) take
  nothing of Node's, so the video page marks its narration with them too (`house/browser-imports`).
- **At video's rate.** Kokoro speaks at 24 kHz; each sentence is brought to the soundtrack's 48 by a
  windowed sinc (`resampledOf`), its pitch and its level kept, nothing added above it.
- **Heard first.** `pnpm video:say "<sentence>"` says one into `videos/say.wav`, as a recording would:
  for hearing how a sentence, or a name in it, comes out before a video says it, its names marked by
  their sounds or not: `pnpm video:say "On to [Gocław](/ɡˈɔtswɑf/)."`.

## From the video page (`jobs/jobs.service.ts`, `RecordingJobs`)

The video page's panel records through the studio's dev server (`recorderPlugin`, in its `vite.config.ts`, which
only carries requests, at the routes the page asks at, to the `RecordingJobs` and the `Voice` the studio makes, and
to the parser, which reads a city's videos as they are asked for, `projectsAnswerOf`, refusing one it refuses in its
own words): `recorderAnswerOf` answers each, a web `Request` in
and a `Response` out, so it holds whichever server runs it (Vite's, through srvx's `toNodeHandler`). Each recording
is the command run as a process of its own, as one would type it (`argsOf`, which `recordingOf` reads back), its
page where the request was sent (`--origin`), so a restart of the dev server stops none; its status file
(`.cache/recording.json`) says how it goes, its log (`.cache/recording.log`) what it said, for one that
fails; Cancel is Ctrl+C. One records at a time.

## A thumbnail (`thumbnail.service.ts`, `ThumbnailShooter`)

A YouTube thumbnail, ready to upload: the studio's thumbnail page (`/<city>/thumbnail`, `ThumbnailView`, in
`../features/video/thumbnail/`), a city's whole network, today's or as one of its videos ends on it (`--video`, the
plan its project names built), and over it, on the left, its words and RailLineage's mark, taken once in the
studio's Chrome. What it shows is the page's: the command reads the city's videos through the parser, to refuse one
the city has not before the page would draw the network today for it (`readVideos`, `thumbnailVideoOf`, which says
which it has), and asks the page by its address (`thumbnailQueryOf`: `video=`, and `words=0` for none, which the
page reads back, `thumbnailAskedOf`).

- **Framed to the right side.** The page's map keeps clear all of the picture outside `NETWORK_AREA` (its padding,
  `roomAround`), clear of the words on the left and of the edges a phone may crop, and fits the whole network in it
  as it is ready (`TransitMap.fitNetwork`), by its facts' extent, the map's own rule. The network is at rest, as the
  engine opens the city (`NetworkFacts.planToOpen`): the plan its video ends on built, or today's, or a network never
  built on its first plan.
- **Bold at phone size, sharp at 4K.** A small window (512 × 288, `THUMBNAIL_VIEWPORT`) drawn at 7.5 device pixels
  to each: the lines keep their usual width, so in a 3840 × 2160 picture they stand out.
- **Bare and navy.** The map draws its basemap bare (`MapProps.basemap`: its land and water alone, no roads,
  buildings, borders or names), and a layer laid over it in `lighten` turns its dark ground navy and leaves the
  lines' colours.
- **Its words, its video's.** Its project's (`thumbnail`: `title`, `year`, `hook`), each the city's own where it
  gives none: the network's name as the title (`KYIV METRO`), the year in big yellow (the one in the plan's name,
  `Kyiv 2070`; with no plan, the year the network opened, the site's: `NetworkSummary.openedYear`), each its facts',
  and a hook only where its project gives one (`WHAT IF?`); a long line is set smaller to fit (`wordsOf`,
  `fittingSizeOf`). Other words are a change to the project, reviewed as any. They are laid out at the thumbnails'
  design size, 1280 × 720, and scaled onto the picture (`ThumbnailWords`), in Outfit, the wordmark's typeface,
  served by the studio from its own cache as the theme's type is (`THUMBNAIL_TYPE`), and waited for; the mark is
  core's (`LogoMark`, `LogoWordmark`). `--no-words` leaves the map alone, for a design of one's own.
- **Taken once drawn.** The page's handle (`useRecordedThumbnail`) says it is ready once its map is, the network
  framed, and its words' type loaded, and when it is drawn, as a video's does; a still, it has nothing to start.

## A city's pictures (`pictures.service.ts`, `PictureTaker`)

The site's pictures of a city, beside its network (`data/cities/<country>/<city>/`): its landing card's, dark and
light, and its social card, the one a link to it shows. Each is the studio's picture page (`/<city>/picture/<picture>`,
`PictureView`, in `../features/pictures/`): the basemap in the picture's theme, standing still (`BasemapStill`, the
map's), framed on the network's extent with today's track over it, a network never built its first plan dashed
(`NetworkFacts.sketch`), taken once in the studio's Chrome and written through the parser (`writePicture`). What it
shows is the page's; what each picture is kept as is the parser's (`CITY_PICTURES`: its size, the room the site lays
it out in, and its format, drawn at `PICTURE_SCALE`, twice it).

- **A city the site lists.** `pnpm data:pictures <city>` draws one; with none, every city listed
  (`data/cities/cities.json`); one not listed is refused, as the site shows no picture of it.
- **A Chrome for each size.** The landing's pictures in a window of theirs, the social card in its own, each
  city's page drawn in turn in it, on a fresh profile, thrown away as it closes.
- **Taken once drawn.** The page's handle (`useRecordedPicture`) says it is ready once its still is made, and
  drawn once the still's style is in and its tiles are; a network with no track has nothing to frame, and its
  page says so and never gets ready, which the command says rather than write a picture of nothing.
- **Only while the studio is served**: the pictures are the studio's pages, so `pnpm studio` is running (port
  5181, or `--origin`).

## A check as YouTube streams it (`check.service.ts`, `YouTubeChecker`)

A video uploaded in 4K still reaches most of its viewers at 1080p or less, in YouTube's own copy,
whose bitrate is a fraction of the upload's: what a recording looks like there is what that copy keeps.
The check makes that copy, scores it, and says where it fails, so a change to how a video looks is
measured against it rather than guessed.

- **YouTube's copy, as YouTube makes it.** The recording brought to 1080p (its short side: a Short's
  width), encoded in VP9 at about what YouTube streams 1080p at (`YOUTUBE_BITRATES`: 2.5 Mbps at up to 30
  frames a second, 3.5 above; YouTube publishes no figure), in two passes, as YouTube spends its bits
  where they are needed. Written as `youtube.webm`, to watch.
- **Each frame scored.** ffmpeg's SSIM, the copy's frame against the recording's at its size: 1 the same
  picture. A frame below `SMEARED_SIMILARITY` (0.93) is smeared: its buildings run together, thin streets
  fade, a line loses its glow. The frames are paired by count (`FRAME_COUNT_STAMPS`), never by time:
  the WebM copy keeps its times in whole milliseconds, so at 60 frames a second every third is stamped
  late, and paired by time it met the recording's frame before it, scored as smeared wherever the
  picture moved.
- **What it says.** The average, the share of frames smeared, and the worst moments (`WORST_MOMENTS`,
  each `WORST_GAP_SECONDS` from a worse one) at their times in the video, each pictured as
  `worst-<n>.png`: the recording on the left, YouTube's copy on the right.
- **A part, for speed.** VP9 is slow: 20 s of a 4K recording takes about a minute, so `--from` and
  `--seconds` check a part, the same part of the recording each time.

## Traps

- **The Chrome installed on this machine**, through `playwright-core`: no browser is downloaded.
- **ffmpeg installed** where Homebrew or the system puts it (`FFMPEG_LOCATIONS`): `brew install ffmpeg`;
  the check also takes ffprobe, beside it, and libvpx, which Homebrew's has.
- **The studio, served**: by `pnpm studio` (port 5181, `STUDIO_ORIGIN`, and no other: Vite stops rather than take
  the next), or at the origin given; a studio not served is said so before Chrome starts.
- **Ctrl+C is the recorder's own** (`launchOptionsOf`: Playwright's would end the process before it
  could cancel), and ffmpeg cut short is killed, never asked to stop: it hears a stop only between
  frames, so one waiting on its open input for the next would never end.
