# Video

A city's history as a video, to record (`pnpm video:record <city>`). The feature's top holds the frame
and its time; `composition/` what a video is made of: its project, its clips, and their composition on the
map's film; `insights/` is the panels round the map; `timeline/` the setup page's timeline; `youtube/` the
video's page on YouTube, timed from its composition; `thumbnail/` its thumbnail, a still of its own
(`/<city>/thumbnail`), which `pnpm video:thumbnail` takes.

A video is made of its project (`videoProjectOf`: its cut; the plan the city's video its address names plays
after the history, and the words it says, its project's, `data/videos/<city>/<video>.json`, read through the
parser; how it is seen and how fast, as its address asks), which gives its clips, in order (`videoClipsOf`): the title, the history, the
whole network, its numbers, the end card, the outro, and, with a plan, the plan, its finale and its end card
in the end card's place. Each clip owns all it is (`VideoClip`): whether it shows the network as built or
with the plan laid on it; its shots on the map's track, each framed as the map is then (a `VideoFraming`, of
`FRAMINGS`: seen as asked or flat, the camera going to each change or still, the room kept clear at the
frame's edges, what the map draws over the network, how the camera comes to it) and a hold of the network
or a play of it; the pieces it lays over the map, carried from clip to clip (the minimap, the date card and
its totals, the panels, the end cards, the map dimmed) or its own for a while (the title, the plan's name);
its sounds; the music's level from its start; and its words. Composed (`compositionOf`), its clips are
placed end to end on the film, each piece run over the clips that show it (`runsOf`, `PIECE_MOTIONS`), the
changes of the plays that caption theirs listed, and the whole scored: each clip is a part of the video
(`VideoClip.part`, the parser's `VideoPart`), which a chapter may start at and the timeline names
(`CLIP_LABELS`), and nothing branches on it.

It opens where it ends: its first frame is the network as the video leaves it, the plan it plays
built, close in at its heart, the station with the most lines to be had (the facts' `heart`, its shot's camera
there at once, `ShotMove`'s `closesUp`, seen as asked); as the title shows, the camera rises to look down on the whole of it, flat,
filling the frame (`opening`); then the
history plays from its first change, and the plan after it, seen as asked, the plan faster
(`VIDEO_PLAN_PACE`). After a plan comes its finale, without a cut (`finale`): the camera rises from the
plan's last change to the whole network in one slow move, lying flat as it goes, room kept for the
plan's end card (`FINALE_RISE_MS`), and stays there to the end, framing it no more (`videoFilmOf`: a shot
framed as the one before it has no move of its own).
As it rises, the map shades how much of the city is within a walk of a station as the plan is laid on the
network (`playheads.laid()`: every dated change done, what is closed with no return dated back), and what the
plan gains on it spreads over it, out from the stations that bring it, in a colour of its own
(`FRAMINGS.finale`, the map's coverage with `gain`): the end card's figures are the same measures', the
plan's network as it is laid on and once built (`planGainOf`), so what it says is what the map shows, and
what the plan's card says it adds.
After the end card it ends on its outro, ten seconds of the whole network alone, flat and dimmed
(`OUTRO_DIM`), nothing over it: where YouTube lays its end screen, which shows over a video's last 5 to
20 seconds. The camera goes to every change as the explorer's does,
each played as the map's `CHANGE_PLAYS` says; and it never stands still, drifting round what it
looks at while nothing else moves it (`drift`); the far city fades into a haze at the top of the frame. Planned track is bold
wherever the video shows it.

A tall frame is a Short (`videoCutOf`), recorded at a Shorts size (`--size 1080x1920`): it opens as the
whole video does, then holds the whole network flat in its frame (`timelapse`), the camera free, as its
history plays as fast as fits it in `SHORT_HISTORY_SECONDS` (`videoFilmOf`, from its film's length for
it at the speed asked), and ends on its end card: no minimap, no captions, no panels, no plan
and no outro, as Shorts have no end screen; under a minute in all.

It sounds as it moves (`sound/`): a chord swells as the title rises, and as a plan starts; each
change sounds as it starts to draw, not as the camera sets off for it, by its kind (`stepSoundsOf`): a
line opening, a closure for good or a softer one for a spell, a return in two notes rising, a day's
renames in two, the old name and the new; each station appearing on a line plays the melody's next
note on its line's instrument, each line its own (`LINE_INSTRUMENTS`), so a network grows to a tune
(`MELODY`), the line drawing between them in silence; a year going by ticks, softly, a few a second at most; the panels pop in;
the end card rings out, softly, as it comes or once anything said over it is done, never under the words. Its
score (`VideoScore`) is the whole video's, made of its composition at once (`scoreOf`): each clip's sounds,
music and words from its start, a year's tick as the film turns to it (`Film.years`), each change's sounds as it
starts to draw and each station's note as it comes (`Film.steps`), heard in order of time
(`heardIn`, `saidIn`): a sound heard again before its gap is let go, so a Short's fast run never roars. What each
sounds like is a tone said as data (`SOUND_VOICES`), and how loud it is heard is its role's
(`SoundRole`, `LOUDNESS`): every change, station and panel alike, whatever its note or its line's
instrument, a year's tick under them, the chords their own; the score keeps every sound at its time from
the video's start, and the page's handle gives them to the recorder (`sounds`), which makes
them into the video's soundtrack and lays any music asked for under them (`pnpm video:record --music`), at
the level each clip sets from its start (`VideoClip.music`, `MUSIC_LEVELS`, a `MusicCue` each): half the track's
own through the history, a fifth from a plan's start to the end, under its voice, held rather than dipping
under each sentence. The setup page plays the same soundtrack as the video plays there (`useVideoSound`, the
effect that gives the store's score, words and playback to the `SoundPlayer`): the Node side's mix itself
(`soundtrackOf`, shared with the page), made half a second at a time a second ahead of the video's time and
put on the browser's audio clock where that time falls, in both channels at the share the recording lays
it in (`STEREO_SHARE`), all taken off as the video is paused, sought or stepped, and played again from
where it then stands; muted by the timeline's button (`MUTE`), the next video opened muted too until heard
again. A browser lets a page sound only once it is clicked or typed in, so the setup page is heard from
its first click or key on; the music, a file only a recording is given, is the MP4's alone.

It says its plan (`voice/`), where its project has a narration (`CityVideo.narration`), each name its city's
videos give the sounds of marked with them (`CityVideos.pronunciations`, the studio's Node side's `markedOf`),
so the voice says it as the city does: as it opens, the store asks the studio's dev server for each sentence said (`VOICE_ROUTE`,
the Node side's `recorderPlugin`, which says each in the videos' voice, its `Voice`, and keeps it for the recording), all
together, the voice saying one at a time: its samples at the soundtrack's rate (`voiceClips`), which say how long it takes to say
(`spoken`) and are what the setup page plays; it
is ready only once they have come, and stays loading if they cannot, so a video meant to say its plan is
never recorded without it. As the plan starts, it asks the recorder for each sentence, one after another
with a breath between (`narrationOf`, `saidIn`, a `SpokenCue` each), which says them, the tones
lowered under them, whatever is drawn meanwhile: the words are about the plan as a whole, never one
change's. If they would outlast the plan at its own pace, the whole plan plays slower, evenly, until they
fit (`fittedPaceOf`), its length its film's, its camera's every move planned ahead from where the shot
before left it, measured again at the pace each measure asks, as the camera's shortest moves do not slow
with it (`videoFilmOf`, `FIT`), so the words end as the plan does; no change is held for them. As the plan's end card comes, it says its project's closing
(`CityVideo.closing`) the same way, the card's figures rolling on from today's one after another, each over
its share of the words, so the last lands as the voice does (`planFiguresOf`); then the card holds,
a summary to read, nothing moving but the camera's drift (`END_HOLD_MS`), its own time at the least
(`ClipHold.afterWordsMs`), so the outro is never talked over.

Numbers roll on `core`'s reels, and there is one clock: a recorder replaces `performance.now` and
`requestAnimationFrame`, and the store's frames and `CountingValues` both read them. The video is a function
of its time, where it stands (`seconds`): the time its playback was last set at, kept whole, and, playing, as
far on as the page's clock has moved since (`TICK`), read to the microsecond, so the same however the clock got
there, a frame at a time or at once (`videoSecondsOf`, `VideoPlayback`). Started (`START`), it is played,
paused, stood at any time (`SEEK`), or stepped a frame of its recording at a time, frame n at n / fps (`STEP`,
`frameAt`), and played once over, it starts again (`PLAY`). Its composition's film (`videoFilmOf`: its
clips' shots in turn, each a shot of the map's `Film`) gives the clip then (`clipIndexAt`, by
`Film.indexAt`), the map's props (`Film.propsAt`: its time among them, and the film the map draws its
frame by), and where the history is: `core`'s clock at that time of the play's schedule (`clockOn`), or at
the moment a shot holds (`clockAt`), never held for tiles, as a recorder waits for each frame to draw. The
change captioned is the last the film has started of those its clips caption (`ClipPlay.captions`,
`VideoComposition.captioned`), the change its step plays (`FilmStep.change`) said, its caption fading out once
its step ends. So the date card is
`CountingDate` on where the history is, counting as the explorer's does: its day, its month and its year
each on its own reel, on one clock, so a day goes by on the day's reel alone, a jump turns all
three as one movement, and as the history races the day and month spin, blurred, the year rolling as
each one goes, all landing on the day a change is drawn on. What has a
fixed start and end, a panel's number or an end card's, is `countOf` on its piece's time (`countedIn`), with
`ReelNumber`. A viewer who asks for less motion gets the date card's numbers straight away; a recording
still rolls, as Playwright's Chrome reports no preference whatever the machine's is.

Where things lie is said once, in the frame's own units, hundredths of its width (`cqw`) or of its shorter side
(`cqmin`), never the window's (`house/frame-units`): the frame is a size container, laid out at the size it
records at wherever it is shown, its own page, the window its size, or a box on the setup page, scaled to fit.
A width over the map (`INSIGHTS_COLUMN_CQW`, `PLAN_END_CQW`) is a constant
that lays the piece out and gives the map its padding; a plan's name stands under the minimap by the
minimap's own measures (`PLAN_INTRO_TOP_CQMIN`); the right-hand panels start where the date ends,
as they follow it in one column; and a chart measures what its panel leaves (`VideoPanelChart`), as
the panel mounts, long before it shows.

| Where                              | What                                                                                                                                                                                                                                         |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `video.utils.ts`                   | The rules: the cut (`videoCutOf`), the video its address names (`videoNamedOf`) and the plan it plays (`videoPlanOf`), its time (`videoSecondsOf`) and frames, what it tells a recorder (`pageStateOf`), its address                         |
| `composition/clips.utils.ts`       | What a video is made of: its project, as its address asks (`videoProjectOf`), and its clips (`videoClipsOf`); `composition.constants.ts` how each frames the map (`FRAMINGS`), how long each holds, how each piece comes and goes            |
| `composition/film.utils.ts`        | The film: the clips' shots on the map's `Film`, each seen as its framing has it, a play as fast as fits a Short's history or its clip's words, a hold waiting for its words (`videoFilmOf`)                                                  |
| `composition/pieces.utils.ts`      | What shows over the map when: each piece's runs over the clips that show it (`runsOf`), and how much of each shows at a time (`videoLayersOf`)                                                                                               |
| `composition/composition.utils.ts` | The composition: the clips placed on the film, their pieces' runs, the changes captioned and the score (`compositionOf`); the clip at a time (`clipIndexAt`)                                                                                 |
| `video.store.ts`                   | The state: the video at its time, its project and its composition, the clip it is in, its map's props, its caption, its panels, its score, its words said and whether it is heard                                                            |
| `city.store.ts`                    | The city shown: its network, fetched where the studio serves the data, and its videos, each project as its dev server reads it through the parser (`fetchVideos`, `PROJECTS_ROUTE`), with the pronunciations they share                      |
| `city.composable.ts`               | The effect: the city a page shows, fetched as its address names it (`useShownCity`), the setup, preview and thumbnail pages'; `components/CityLoading` in its place until then                                                               |
| `recorded.composable.ts`           | The effect: the handle a recorder knows the page by (`PageHandle`), offered through the studio's `useRecordedPage` by the page recorded alone (`PreviewPage`); the map is `core`'s (`useTransitMap`), given the store by the frame           |
| `components/`                      | The frame (`VideoView`, given what it shows by its page, `VideoAsked`), and what shows over the map: title, minimap, date, caption, the plan's name, the end cards                                                                           |
| `insights/insights.utils.ts`       | The panels' numbers, asked of the network, and how each panel comes in                                                                                                                                                                       |
| `sound/sound.utils.ts`             | The score, the whole video's from its clips and its film (`scoreOf`): which sounds a change makes, a melody's note on a line's instrument, when one is heard again; `sound.constants.ts` their tones                                         |
| `sound/player.service.ts`          | `SoundPlayer`: the soundtrack heard as the video plays, a stretch at a time on the browser's audio clock, a second ahead of the video's time; `sound.composable.ts` the effect that gives it the store's (`useVideoSound`), the setup page's |
| `voice/voice.utils.ts`             | What the video says, over the plan and its end card: when each sentence is said from its clip's start (`narrationOf`), and from when to when the words are said (`spokenSpanOf`)                                                             |
| `insights/components/`             | The panels, a column each side; their charts are `core`'s (`@raillineage/core`'s `charts/`), as the explorer's                                                                                                                               |
| `record/`                          | The setup page's (`/<city>/`): the video itself, laid out at the size it records at and scaled to fit, its timeline under it, every setting, Record and how the recording goes                                                               |
| `youtube/youtube.utils.ts`         | Its page on YouTube (`youtubePageOf`): each chapter timed where the video comes to its point (a part, a day, a line of its plan), in its description; what YouTube would refuse; `components/` the card                                      |
| `thumbnail/`                       | A video's thumbnail, a still (`/<city>/thumbnail`, `ThumbnailView`): the network at rest, framed in the picture's right side on a bare basemap tinted navy, its words over it (`wordsOf`); its store, its handle                             |
| `timeline/`                        | The setup page's timeline (`VideoTimeline`): to the start, a frame back, play or pause, a frame on, its time and frame (`timecodeOf`), its clips along the bar where each plays (`timelineSpansOf`), and the bar, set anywhere               |

Two of the studio's pages (`pnpm studio`, `src/pages/`): the video, `/<city>/preview`, which a recorder
records and starts itself, and which, watched, plays as soon as it is ready; and its setup, `/<city>/`
(`record/components/VideoRecordSetup.vue`), which shows the video itself, as it plays there too, laid out at the
size it records at and scaled to fit, watched, never handled, as the camera is the film's, its timeline under it;
its city is picked in the header (`CitySelect`, `core`'s), and its video among the city's, or none, its history alone
(`city.store.ts`: each page fetches the city's network and its videos as it is shown); under the timeline, its
page on YouTube (`VideoYoutube`), timed as the video is set up, its speed, its view and its words said, the
problems YouTube would have with it above it; none for a Short, which takes none of its project's. What a video
shows, which of the city's videos, its view and speed (`VideoAsked`), is both pages' address, read by `videoAskedOf` and
written by `videoQueryOf` (`videoAddressOf`, `videoSetupAddressOf`), all in `video.utils.ts`, and given the
frame by its page: set up otherwise, or at another size, the video opens afresh. Record asks the studio's dev server to record it (`record.store.ts`), which
the studio's Node side's `RecordingJobs` does (`src/node/`), through its `recorderPlugin`, recording the page where the studio serves it; the page asks how it
goes each second while it records. What it sends is the city and the query, never a video or a view:
those are the video's address, which only the app reads. The recorder's own rules, its sizes and
longest, its defaults and where the video is, come from the Node side's `recording.constants.ts`
and `recording.utils.ts` (`~/node/recorder/`), which take nothing of Node's.

The map is given the film's props at the video's time (`mapProps`, through `core`'s composable, which gives
it each change), with the video's own look and its outline once it comes; the store commands it nothing, as
the camera is the film's. The store opens on the network as the map's element is laid out, at its size
(`OPEN`), its project made of what its address asks and its composition at once, made again once the voice
says how long its words take, and a browser that cannot draw the map leaves the error standing: a video has
nothing to show without it.

A new kind of stretch in a video is one new clip in `videoClipsOf`: its shots, framed as one of `FRAMINGS`
or a framing of its own, the pieces it lays over the map, its sounds, its music and its words. Nothing else
branches on it: the composition places it, runs its pieces, captions its plays and scores it as any other.
