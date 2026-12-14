# Results

Run on 2026-12-14: 8 videos, two models, one run each.

| Model | Success | Valid JSON, first try | Retries | First text (median) | Full reply (median) | Cost per video |
|---|---|---|---|---|---|---|
| gemini-3.8-flash | 8/8 (100%) | 8/8 (100%) | 0 | 7.3 s | 8.1 s | $0.0142 |
| gemini-3.5-flash-lite | 8/8 (100%) | 8/8 (100%) | 0 | 4.4 s | 4.6 s | $0.0058 |

- **Success**: ends with three comments that follow the schema, at three different moments that exist in the video, after at most one retry. It does not measure how funny they are; judge that from the comments below.
- **Valid JSON, first try**: the first reply parses and follows the schema.
- **Full reply** includes the retry when there was one. Pauses for rate limits are not counted.
- **Cost** is an estimate from the tokens used, at Google's paid list price. On the free tier the actual charge is $0.

## What each model wrote

| Video | Model | Comments |
|---|---|---|
| Surprised Kitty (Original) | gemini-3.8-flash | 00:03 Bro freezes mid-stretch like he just remembered he left the stove on.<br>00:08 Bro's paws go up like he's surrendering to the tickle police.<br>00:13 The brain cells completely disconnect right here. |
| Surprised Kitty (Original) | gemini-3.5-flash-lite | 00:00 Bro put his paws up like he's being arrested<br>00:06 That little sound it makes is so cute<br>00:12 Little dude is questioning his entire existence |
| Me at the zoo | gemini-3.8-flash | 00:03 Had to turn around just to make sure they didn't wander off during his intro<br>00:10 Bro paused like he was trying to remember the anatomical word for trunk<br>00:17 18 seconds into YouTube history and he's already out of talking points |
| Me at the zoo | gemini-3.5-flash-lite | 00:01 Bro looks like he's holding back a sneeze.<br>00:06 The profound realization that elephants have trunks.<br>00:13 And that is all he had to say. |
| Keyboard Cat! - THE ORIGINAL! | gemini-3.8-flash | 00:19 Bro is feeling the music in his soul with that head roll<br>00:27 He's locked in and looking directly at the camera. A true professional.<br>00:38 When the cat vocal harmonies kick in and take the song to another dimension |
| Keyboard Cat! - THE ORIGINAL! | gemini-3.5-flash-lite | 00:03 Bro thinks he's Mozart<br>00:19 Feeling the passion right here<br>00:37 The meows are sending me |
| Charlie bit my finger - again ! | gemini-3.8-flash | 00:16 He literally just told us Charlie bit him and then immediately stuck his finger right back in there.<br>00:32 Charlie looking at him like 'and I will gladly do it again.'<br>00:41 The casual hand behind the head while recounting the trauma is legendary. |
| Charlie bit my finger - again ! | gemini-3.5-flash-lite | 00:03 Bro is just minding his own business chewing his finger.<br>00:23 The exact moment he regrets his entire life.<br>00:43 Charlie is living his absolute best life. |
| Rick Astley - Never Gonna Give You Up (Official Video) | gemini-3.8-flash | 01:42 The bartender casually doing a full backflip off the counter like it's part of the standard customer service training.<br>02:06 Bro heard the beat drop and decided the chain link fence owed him money.<br>02:45 Just walking home at night and accidentally stumbling across a ninja training arc under the bridge. |
| Rick Astley - Never Gonna Give You Up (Official Video) | gemini-3.5-flash-lite | 00:07 Bro is so happy he found the brick wall he always wanted<br>01:43 Bro just did a backflip over the bar like it's normal<br>02:07 Bro is auditioning for ninja warrior outside a random fence |
| PSY - GANGNAM STYLE M/V | gemini-3.8-flash | 00:15 내가 꿈꾸는 럭셔리 휴가 현실판ㅋㅋㅋ<br>01:54 엘리베이터 문 열렸을 때 마주치면 바로 비명 지를 자신 있음<br>03:16 화장실에서 저러면 변기 뚫릴 듯ㅋㅋㅋㅋ |
| PSY - GANGNAM STYLE M/V | gemini-3.5-flash-lite | 00:17 Bro got startled by the beat drop<br>01:08 Cool guys don't look at explosions<br>04:07 The cartoon ending was the best part |
| Evolution of Dance | gemini-3.8-flash | 02:22 Bro literally vanished into the shadow realm for five seconds just to commit to the bit<br>03:42 That dramatic pause had the entire venue holding its breath for Outkast<br>04:24 He risked it all for Sir Mix-A-Lot and landed directly behind the speaker 💀 |
| Evolution of Dance | gemini-3.5-flash-lite | 02:23 Bro just faceplanted right into the shadow realm<br>04:54 He launched himself into orbit for that kick<br>05:58 Bro just clocked out and went home |
| Big Buck Bunny - Official Blender Foundation Short Film | gemini-3.8-flash | 04:36 Rambo training montage: 90% deadly booby traps, 10% jump rope cardio session.<br>06:16 Bro got sent straight into low Earth orbit.<br>08:08 Taking flying a kite to a whole personal level. |
| Big Buck Bunny - Official Blender Foundation Short Film | gemini-3.5-flash-lite | 00:24 Bro really just vanished from existence.<br>01:28 Bro is playing 4D chess with fruit.<br>08:08 Bro turned the squirrel into a kite. |
