// Built-in decks. Furigana uses Anki's notation: 食[た]べる, with a space before a
// kanji that follows other text. A card's id comes from its Japanese text, so
// lines can be added, moved or corrected without losing anyone's progress.
(function (root) {
  'use strict';

  const KANA = `あいうえお かきくけこ さしすせそ たちつてと なにぬねの はひふへほ まみむめも やゆよ らりるれろ わをん
がぎぐげご ざじずぜぞ だぢづでど ばびぶべぼ ぱぴぷぺぽ`.split(/\s+/).flatMap((row) => [...row]);
  const BLENDS = 'きゃ きゅ きょ しゃ しゅ しょ ちゃ ちゅ ちょ にゃ にゅ にょ ひゃ ひゅ ひょ みゃ みゅ みょ りゃ りゅ りょ ぎゃ ぎゅ ぎょ じゃ じゅ じょ びゃ びゅ びょ ぴゃ ぴゅ ぴょ'.split(' ');

  // Word | meaning | example | example meaning
  const WORDS = `
私[わたし]|I, me|私[わたし]は 学生[がくせい]です。|I am a student.
これ|this (near me)|これは 何[なん]ですか。|What is this?
それ|that (near you)|それは 私[わたし]の 本[ほん]です。|That is my book.
あれ|that (over there)|あれは 駅[えき]です。|That over there is the station.
何[なに]|what|何[なに]を 食[た]べますか。|What will you eat?
誰[だれ]|who|あの 人[ひと]は 誰[だれ]ですか。|Who is that person?
どこ|where|トイレはどこですか。|Where is the toilet?
いつ|when|いつ 日本[にほん]へ 行[い]きますか。|When are you going to Japan?
どうして|why|どうして 来[き]ませんでしたか。|Why didn't you come?
いくら|how much (price)|これはいくらですか。|How much is this?
はい|yes|はい、そうです。|Yes, that's right.
いいえ|no|いいえ、 違[ちが]います。|No, that's wrong.
人[ひと]|person|あの 人[ひと]は 先生[せんせい]です。|That person is a teacher.
友達[ともだち]|friend|友達[ともだち]と 映画[えいが]を 見[み]ました。|I watched a film with a friend.
先生[せんせい]|teacher|先生[せんせい]に 聞[き]きます。|I'll ask the teacher.
学生[がくせい]|student|妹[いもうと]は 学生[がくせい]です。|My younger sister is a student.
子供[こども]|child|子供[こども]が 二人[ふたり]います。|I have two children.
男[おとこ]の 人[ひと]|man|あの 男[おとこ]の 人[ひと]は 誰[だれ]ですか。|Who is that man?
女[おんな]の 人[ひと]|woman|女[おんな]の 人[ひと]が 待[ま]っています。|A woman is waiting.
家族[かぞく]|family|家族[かぞく]は 四人[よにん]です。|There are four people in my family.
お 父[とう]さん|father|お 父[とう]さんは 会社員[かいしゃいん]です。|My father is an office worker.
お 母[かあ]さん|mother|お 母[かあ]さんは 料理[りょうり]が 上手[じょうず]です。|My mother is good at cooking.
お 兄[にい]さん|older brother|お 兄[にい]さんは 背[せ]が 高[たか]いです。|My older brother is tall.
お 姉[ねえ]さん|older sister|お 姉[ねえ]さんは 東京[とうきょう]に 住[す]んでいます。|My older sister lives in Tokyo.
弟[おとうと]|younger brother|弟[おとうと]は 十歳[じゅっさい]です。|My younger brother is ten.
妹[いもうと]|younger sister|妹[いもうと]と 遊[あそ]びました。|I played with my younger sister.
今日[きょう]|today|今日[きょう]は 暑[あつ]いですね。|It's hot today, isn't it?
明日[あした]|tomorrow|明日[あした] 会[あ]いましょう。|Let's meet tomorrow.
昨日[きのう]|yesterday|昨日[きのう]は 雨[あめ]でした。|It rained yesterday.
今[いま]|now|今[いま] 何時[なんじ]ですか。|What time is it now?
朝[あさ]|morning|朝[あさ] 六時[ろくじ]に 起[お]きます。|I get up at six in the morning.
昼[ひる]|noon, daytime|昼[ひる]にラーメンを 食[た]べました。|I ate ramen at noon.
夜[よる]|night|夜[よる]は 静[しず]かです。|It's quiet at night.
毎日[まいにち]|every day|毎日[まいにち] 日本語[にほんご]を 勉強[べんきょう]します。|I study Japanese every day.
週末[しゅうまつ]|weekend|週末[しゅうまつ]は 何[なに]をしますか。|What will you do at the weekend?
今年[ことし]|this year|今年[ことし] 日本[にほん]へ 行[い]きます。|I'm going to Japan this year.
来年[らいねん]|next year|来年[らいねん] 大学[だいがく]に 入[はい]ります。|I start university next year.
時間[じかん]|time, hour|時間[じかん]がありません。|There's no time.
食[た]べる|to eat|朝[あさ]ご 飯[はん]を 食[た]べる。|I eat breakfast.
飲[の]む|to drink|水[みず]を 飲[の]みます。|I drink water.
行[い]く|to go|学校[がっこう]へ 行[い]きます。|I go to school.
来[く]る|to come|友達[ともだち]が 家[うち]に 来[き]ます。|A friend is coming to my house.
帰[かえ]る|to go home|七時[しちじ]に 家[うち]へ 帰[かえ]ります。|I go home at seven.
見[み]る|to see, to watch|テレビを 見[み]ます。|I watch TV.
聞[き]く|to listen, to ask|音楽[おんがく]を 聞[き]きます。|I listen to music.
読[よ]む|to read|本[ほん]を 読[よ]みます。|I read a book.
書[か]く|to write|名前[なまえ]を 書[か]いてください。|Please write your name.
話[はな]す|to speak|日本語[にほんご]を 話[はな]します。|I speak Japanese.
言[い]う|to say|もう 一度[いちど] 言[い]ってください。|Please say it once more.
買[か]う|to buy|新[あたら]しい 靴[くつ]を 買[か]いました。|I bought new shoes.
する|to do|宿題[しゅくだい]をします。|I do homework.
ある|to be, to have (things)|机[つくえ]の 上[うえ]に 本[ほん]がある。|There is a book on the desk.
いる|to be, to have (people, animals)|公園[こうえん]に 犬[いぬ]がいる。|There is a dog in the park.
起[お]きる|to get up|毎朝[まいあさ] 早[はや]く 起[お]きます。|I get up early every morning.
寝[ね]る|to sleep, to go to bed|十一時[じゅういちじ]に 寝[ね]ます。|I go to bed at eleven.
会[あ]う|to meet|駅[えき]で 友達[ともだち]に 会[あ]います。|I'll meet a friend at the station.
待[ま]つ|to wait|ちょっと 待[ま]ってください。|Please wait a moment.
分[わ]かる|to understand|日本語[にほんご]が 分[わ]かりますか。|Do you understand Japanese?
知[し]る|to know|その 人[ひと]を 知[し]っています。|I know that person.
思[おも]う|to think|いいと 思[おも]います。|I think it's good.
作[つく]る|to make|晩[ばん]ご 飯[はん]を 作[つく]ります。|I make dinner.
使[つか]う|to use|箸[はし]を 使[つか]います。|I use chopsticks.
入[はい]る|to enter|部屋[へや]に 入[はい]ります。|I go into the room.
出[で]る|to leave, to go out|八時[はちじ]に 家[うち]を 出[で]ます。|I leave the house at eight.
乗[の]る|to ride, to get on|電車[でんしゃ]に 乗[の]ります。|I take the train.
降[お]りる|to get off|次[つぎ]の 駅[えき]で 降[お]ります。|I get off at the next station.
歩[ある]く|to walk|駅[えき]まで 歩[ある]きます。|I walk to the station.
走[はし]る|to run|公園[こうえん]を 走[はし]ります。|I run in the park.
立[た]つ|to stand|ここに 立[た]ってください。|Please stand here.
座[すわ]る|to sit|椅子[いす]に 座[すわ]ります。|I sit on a chair.
開[あ]ける|to open (something)|窓[まど]を 開[あ]けてください。|Please open the window.
閉[し]める|to close (something)|ドアを 閉[し]めてください。|Please close the door.
休[やす]む|to rest, to take time off|明日[あした] 会社[かいしゃ]を 休[やす]みます。|I'm taking tomorrow off work.
働[はたら]く|to work|銀行[ぎんこう]で 働[はたら]いています。|I work at a bank.
勉強[べんきょう]する|to study|図書館[としょかん]で 勉強[べんきょう]する。|I study at the library.
教[おし]える|to teach, to tell|道[みち]を 教[おし]えてください。|Please tell me the way.
覚[おぼ]える|to memorise|漢字[かんじ]を 覚[おぼ]えます。|I memorise kanji.
忘[わす]れる|to forget|傘[かさ]を 忘[わす]れました。|I forgot my umbrella.
住[す]む|to live (somewhere)|どこに 住[す]んでいますか。|Where do you live?
泳[およ]ぐ|to swim|海[うみ]で 泳[およ]ぎます。|I swim in the sea.
遊[あそ]ぶ|to play, to hang out|友達[ともだち]と 遊[あそ]びます。|I hang out with friends.
洗[あら]う|to wash|手[て]を 洗[あら]います。|I wash my hands.
着[き]る|to wear, to put on|シャツを 着[き]ます。|I put on a shirt.
終[お]わる|to finish|仕事[しごと]が 終[お]わりました。|Work has finished.
始[はじ]まる|to begin|授業[じゅぎょう]は 九時[くじ]に 始[はじ]まります。|Class starts at nine.
大[おお]きい|big|大[おお]きい 犬[いぬ]ですね。|That's a big dog.
小[ちい]さい|small|この 部屋[へや]は 小[ちい]さいです。|This room is small.
新[あたら]しい|new|新[あたら]しい 車[くるま]がほしいです。|I want a new car.
古[ふる]い|old (things)|この 寺[てら]はとても 古[ふる]いです。|This temple is very old.
いい|good|いい 天気[てんき]ですね。|Nice weather, isn't it?
悪[わる]い|bad|今日[きょう]は 天気[てんき]が 悪[わる]いです。|The weather is bad today.
高[たか]い|high, expensive|この 時計[とけい]は 高[たか]いです。|This watch is expensive.
安[やす]い|cheap|あの 店[みせ]は 安[やす]いです。|That shop is cheap.
暑[あつ]い|hot (weather)|夏[なつ]は 暑[あつ]いです。|Summer is hot.
寒[さむ]い|cold (weather)|冬[ふゆ]は 寒[さむ]いです。|Winter is cold.
冷[つめ]たい|cold (to touch)|冷[つめ]たい 水[みず]をください。|Cold water, please.
美味[おい]しい|delicious|この 魚[さかな]は 美味[おい]しいです。|This fish is delicious.
楽[たの]しい|fun|旅行[りょこう]は 楽[たの]しかったです。|The trip was fun.
面白[おもしろ]い|interesting, funny|この 本[ほん]は 面白[おもしろ]いです。|This book is interesting.
難[むずか]しい|difficult|漢字[かんじ]は 難[むずか]しいです。|Kanji is difficult.
易[やさ]しい|easy|この 問題[もんだい]は 易[やさ]しいです。|This question is easy.
忙[いそが]しい|busy|今週[こんしゅう]は 忙[いそが]しいです。|I'm busy this week.
早[はや]い|early|まだ 早[はや]いです。|It's still early.
近[ちか]い|near|駅[えき]は 近[ちか]いです。|The station is near.
遠[とお]い|far|学校[がっこう]は 家[うち]から 遠[とお]いです。|School is far from my house.
多[おお]い|many, a lot|人[ひと]が 多[おお]いですね。|There are a lot of people.
少[すく]ない|few, a little|車[くるま]が 少[すく]ないです。|There are few cars.
長[なが]い|long|この 橋[はし]は 長[なが]いです。|This bridge is long.
短[みじか]い|short|髪[かみ]が 短[みじか]いです。|My hair is short.
好[す]き|liked, favourite|日本[にほん]の 音楽[おんがく]が 好[す]きです。|I like Japanese music.
嫌[きら]い|disliked|虫[むし]が 嫌[きら]いです。|I don't like insects.
上手[じょうず]|good at|歌[うた]が 上手[じょうず]ですね。|You sing well.
下手[へた]|bad at|私[わたし]は 絵[え]が 下手[へた]です。|I'm bad at drawing.
元気[げんき]|well, lively|お 元気[げんき]ですか。|How are you?
静[しず]か|quiet|図書館[としょかん]は 静[しず]かです。|The library is quiet.
綺麗[きれい]|pretty, clean|花[はな]が 綺麗[きれい]です。|The flowers are pretty.
有名[ゆうめい]|famous|京都[きょうと]は 有名[ゆうめい]です。|Kyoto is famous.
水[みず]|water|水[みず]をください。|Water, please.
お 茶[ちゃ]|tea|お 茶[ちゃ]を 飲[の]みませんか。|Would you like some tea?
ご 飯[はん]|cooked rice, a meal|ご 飯[はん]を 食[た]べましたか。|Have you eaten?
肉[にく]|meat|肉[にく]は 食[た]べません。|I don't eat meat.
魚[さかな]|fish|魚[さかな]が 好[す]きです。|I like fish.
野菜[やさい]|vegetables|野菜[やさい]をたくさん 食[た]べます。|I eat a lot of vegetables.
果物[くだもの]|fruit|果物[くだもの]を 買[か]いました。|I bought fruit.
卵[たまご]|egg|卵[たまご]を 二[ふた]つ 使[つか]います。|I use two eggs.
パン|bread|朝[あさ]はパンを 食[た]べます。|I eat bread in the morning.
コーヒー|coffee|コーヒーを 一[ひと]つください。|One coffee, please.
レストラン|restaurant|駅[えき]の 前[まえ]にレストランがあります。|There's a restaurant in front of the station.
駅[えき]|station|駅[えき]はどこですか。|Where is the station?
電車[でんしゃ]|train|電車[でんしゃ]が 来[き]ました。|The train has come.
車[くるま]|car|車[くるま]で 行[い]きます。|I'll go by car.
自転車[じてんしゃ]|bicycle|自転車[じてんしゃ]に 乗[の]ります。|I ride a bicycle.
バス|bus|バスを 待[ま]っています。|I'm waiting for the bus.
飛行機[ひこうき]|aeroplane|飛行機[ひこうき]で 日本[にほん]へ 行[い]きます。|I'm going to Japan by plane.
切符[きっぷ]|ticket|切符[きっぷ]を 買[か]います。|I'll buy a ticket.
道[みち]|road, way|この 道[みち]をまっすぐ 行[い]ってください。|Please go straight along this road.
右[みぎ]|right|右[みぎ]に 曲[ま]がってください。|Please turn right.
左[ひだり]|left|銀行[ぎんこう]は 左[ひだり]にあります。|The bank is on the left.
上[うえ]|above, on top|机[つくえ]の 上[うえ]に 猫[ねこ]がいます。|There's a cat on the desk.
下[した]|below, under|木[き]の 下[した]で 休[やす]みます。|I rest under the tree.
中[なか]|inside|かばんの 中[なか]に 何[なに]がありますか。|What's in the bag?
前[まえ]|front, before|店[みせ]の 前[まえ]で 待[ま]ちます。|I'll wait in front of the shop.
後[うし]ろ|behind|車[くるま]の 後[うし]ろに 誰[だれ]かいます。|Someone is behind the car.
隣[となり]|next to|隣[となり]の 人[ひと]は 親切[しんせつ]です。|The person next door is kind.
家[いえ]|house|大[おお]きい 家[いえ]に 住[す]んでいます。|I live in a big house.
部屋[へや]|room|部屋[へや]を 掃除[そうじ]します。|I clean my room.
学校[がっこう]|school|学校[がっこう]は 八時半[はちじはん]からです。|School starts at half past eight.
大学[だいがく]|university|大学[だいがく]で 歴史[れきし]を 勉強[べんきょう]します。|I study history at university.
会社[かいしゃ]|company, office|会社[かいしゃ]は 駅[えき]の 近[ちか]くです。|My office is near the station.
店[みせ]|shop|この 店[みせ]は 十時[じゅうじ]に 開[あ]きます。|This shop opens at ten.
病院[びょういん]|hospital|病院[びょういん]へ 行[い]きました。|I went to the hospital.
銀行[ぎんこう]|bank|銀行[ぎんこう]は 三時[さんじ]までです。|The bank is open until three.
図書館[としょかん]|library|図書館[としょかん]で 本[ほん]を 借[か]りました。|I borrowed a book from the library.
公園[こうえん]|park|公園[こうえん]を 散歩[さんぽ]します。|I take a walk in the park.
トイレ|toilet|すみません、トイレはどこですか。|Excuse me, where is the toilet?
ホテル|hotel|ホテルを 予約[よやく]しました。|I booked a hotel.
本[ほん]|book|この 本[ほん]を 読[よ]みましたか。|Have you read this book?
新聞[しんぶん]|newspaper|父[ちち]は 毎朝[まいあさ] 新聞[しんぶん]を 読[よ]みます。|My father reads the paper every morning.
電話[でんわ]|telephone|後[あと]で 電話[でんわ]します。|I'll call later.
お 金[かね]|money|お 金[かね]がありません。|I have no money.
傘[かさ]|umbrella|傘[かさ]を 持[も]って 行[い]きます。|I'll take an umbrella.
鍵[かぎ]|key|鍵[かぎ]はどこですか。|Where are the keys?
かばん|bag|かばんが 重[おも]いです。|My bag is heavy.
靴[くつ]|shoes|靴[くつ]を 脱[ぬ]いでください。|Please take off your shoes.
服[ふく]|clothes|服[ふく]を 洗[あら]います。|I wash clothes.
時計[とけい]|clock, watch|時計[とけい]を 見[み]ます。|I look at the clock.
机[つくえ]|desk|机[つくえ]の 上[うえ]にあります。|It's on the desk.
椅子[いす]|chair|椅子[いす]が 三[みっ]つあります。|There are three chairs.
窓[まど]|window|窓[まど]から 山[やま]が 見[み]えます。|I can see a mountain from the window.
テレビ|television|テレビを 買[か]いたいです。|I want to buy a TV.
写真[しゃしん]|photograph|写真[しゃしん]を 撮[と]ってもいいですか。|May I take a photo?
手紙[てがみ]|letter|手紙[てがみ]を 書[か]きました。|I wrote a letter.
天気[てんき]|weather|明日[あした]の 天気[てんき]はどうですか。|What's the weather tomorrow?
雨[あめ]|rain|雨[あめ]が 降[ふ]っています。|It's raining.
雪[ゆき]|snow|雪[ゆき]が 降[ふ]りました。|It snowed.
山[やま]|mountain|山[やま]に 登[のぼ]ります。|I climb a mountain.
川[かわ]|river|川[かわ]で 遊[あそ]びました。|We played in the river.
海[うみ]|sea|海[うみ]が 見[み]たいです。|I want to see the sea.
空[そら]|sky|空[そら]が 青[あお]いです。|The sky is blue.
花[はな]|flower|花[はな]を 買[か]います。|I'll buy flowers.
木[き]|tree|高[たか]い 木[き]があります。|There's a tall tree.
犬[いぬ]|dog|犬[いぬ]と 散歩[さんぽ]します。|I go for a walk with the dog.
猫[ねこ]|cat|猫[ねこ]が 寝[ね]ています。|The cat is sleeping.
春[はる]|spring|春[はる]は 花[はな]が 咲[さ]きます。|Flowers bloom in spring.
夏[なつ]|summer|夏[なつ] 休[やす]みに 海[うみ]へ 行[い]きます。|I go to the sea in the summer holidays.
秋[あき]|autumn|秋[あき]は 涼[すず]しいです。|Autumn is cool.
冬[ふゆ]|winter|冬[ふゆ]にスキーをします。|I ski in winter.
頭[あたま]|head|頭[あたま]が 痛[いた]いです。|I have a headache.
目[め]|eye|目[め]が 大[おお]きいですね。|You have big eyes.
耳[みみ]|ear|兎[うさぎ]は 耳[みみ]が 長[なが]いです。|Rabbits have long ears.
口[くち]|mouth|口[くち]を 開[あ]けてください。|Please open your mouth.
手[て]|hand|手[て]をつなぎます。|We hold hands.
足[あし]|foot, leg|足[あし]が 痛[いた]いです。|My foot hurts.
名前[なまえ]|name|お 名前[なまえ]は 何[なん]ですか。|What is your name?
仕事[しごと]|work, job|仕事[しごと]は 何[なん]ですか。|What do you do?
日本語[にほんご]|Japanese language|日本語[にほんご]は 面白[おもしろ]いです。|Japanese is interesting.
英語[えいご]|English language|英語[えいご]で 話[はな]してください。|Please speak in English.
言葉[ことば]|word, language|この 言葉[ことば]の 意味[いみ]は 何[なん]ですか。|What does this word mean?
音楽[おんがく]|music|どんな 音楽[おんがく]を 聞[き]きますか。|What kind of music do you listen to?
映画[えいが]|film|映画[えいが]を 見[み]に 行[い]きます。|I'm going to see a film.
旅行[りょこう]|travel, trip|旅行[りょこう]が 好[す]きです。|I like travelling.
買[か]い 物[もの]|shopping|買[か]い 物[もの]に 行[い]きます。|I'm going shopping.
料理[りょうり]|cooking, dish|日本[にほん] 料理[りょうり]が 好[す]きです。|I like Japanese food.
とても|very|とても 楽[たの]しいです。|It's a lot of fun.
ちょっと|a little|ちょっと 難[むずか]しいです。|It's a little difficult.
たくさん|a lot|たくさん 食[た]べました。|I ate a lot.
もう|already|もう 食[た]べました。|I've already eaten.
まだ|still, not yet|まだ 分[わ]かりません。|I don't understand yet.
いつも|always|いつも 電車[でんしゃ]で 行[い]きます。|I always go by train.
時々[ときどき]|sometimes|時々[ときどき] 料理[りょうり]をします。|I sometimes cook.
一緒[いっしょ]に|together|一緒[いっしょ]に 行[い]きましょう。|Let's go together.
すみません|excuse me, sorry|すみません、 水[みず]をください。|Excuse me, some water please.
ありがとう|thank you|手伝[てつだ]ってくれて、ありがとう。|Thank you for helping me.`;

  // Kanji | meaning | on reading | kun reading | example word | example meaning
  const KANJI = `
一|one|イチ|ひと(つ)|一人[ひとり]|one person
二|two|ニ|ふた(つ)|二月[にがつ]|February
三|three|サン|みっ(つ)|三日[みっか]|the 3rd, three days
四|four|シ|よん、よっ(つ)|四時[よじ]|four o'clock
五|five|ゴ|いつ(つ)|五分[ごふん]|five minutes
六|six|ロク|むっ(つ)|六月[ろくがつ]|June
七|seven|シチ|なな(つ)|七時[しちじ]|seven o'clock
八|eight|ハチ|やっ(つ)|八百[はっぴゃく]|eight hundred
九|nine|キュウ、ク|ここの(つ)|九時[くじ]|nine o'clock
十|ten|ジュウ|とお|十日[とおか]|the 10th, ten days
百|hundred|ヒャク||三百[さんびゃく]|three hundred
千|thousand|セン|ち|千円[せんえん]|one thousand yen
万|ten thousand|マン||一万円[いちまんえん]|ten thousand yen
円|yen, circle|エン|まる(い)|百円[ひゃくえん]|one hundred yen
日|day, sun|ニチ、ジツ|ひ、か|日曜日[にちようび]|Sunday
月|month, moon|ゲツ、ガツ|つき|月曜日[げつようび]|Monday
火|fire|カ|ひ|火曜日[かようび]|Tuesday
水|water|スイ|みず|水曜日[すいようび]|Wednesday
木|tree, wood|モク、ボク|き|木曜日[もくようび]|Thursday
金|gold, money|キン|かね|金曜日[きんようび]|Friday
土|earth, soil|ド、ト|つち|土曜日[どようび]|Saturday
年|year|ネン|とし|今年[ことし]|this year
時|time, hour|ジ|とき|時間[じかん]|time
分|minute, part|フン、ブン|わ(かる)|十分[じゅっぷん]|ten minutes
半|half|ハン|なか(ば)|三時半[さんじはん]|half past three
今|now|コン|いま|今週[こんしゅう]|this week
週|week|シュウ||先週[せんしゅう]|last week
毎|every|マイ||毎日[まいにち]|every day
午|noon|ゴ||午前[ごぜん]|morning, a.m.
人|person|ジン、ニン|ひと|日本人[にほんじん]|Japanese person
男|man, male|ダン、ナン|おとこ|男[おとこ]の 子[こ]|boy
女|woman, female|ジョ|おんな|女[おんな]の 子[こ]|girl
子|child|シ|こ|子供[こども]|child
父|father|フ|ちち|お 父[とう]さん|father
母|mother|ボ|はは|お 母[かあ]さん|mother
友|friend|ユウ|とも|友達[ともだち]|friend
先|ahead, previous|セン|さき|先月[せんげつ]|last month
生|life, birth|セイ、ショウ|い(きる)、う(まれる)|先生[せんせい]|teacher
学|study|ガク|まな(ぶ)|学生[がくせい]|student
校|school|コウ||学校[がっこう]|school
本|book, origin|ホン|もと|日本[にほん]|Japan
名|name|メイ、ミョウ|な|名前[なまえ]|name
上|up, above|ジョウ|うえ、あ(がる)|上着[うわぎ]|jacket
下|down, below|カ、ゲ|した、さ(がる)|地下鉄[ちかてつ]|underground railway
左|left|サ|ひだり|左手[ひだりて]|left hand
右|right|ウ|みぎ|右手[みぎて]|right hand
中|middle, inside|チュウ|なか|中国[ちゅうごく]|China
外|outside|ガイ|そと|外国[がいこく]|foreign country
前|front, before|ゼン|まえ|午前[ごぜん]|morning, a.m.
後|after, behind|ゴ、コウ|うし(ろ)、あと|午後[ごご]|afternoon, p.m.
東|east|トウ|ひがし|東京[とうきょう]|Tokyo
西|west|セイ、サイ|にし|西口[にしぐち]|west exit
南|south|ナン|みなみ|南口[みなみぐち]|south exit
北|north|ホク|きた|北海道[ほっかいどう]|Hokkaido
国|country|コク|くに|外国人[がいこくじん]|foreigner
大|big|ダイ、タイ|おお(きい)|大学[だいがく]|university
小|small|ショウ|ちい(さい)、こ|小学校[しょうがっこう]|primary school
高|high, expensive|コウ|たか(い)|高校[こうこう]|high school
安|cheap, peaceful|アン|やす(い)|安[やす]い|cheap
新|new|シン|あたら(しい)|新聞[しんぶん]|newspaper
古|old|コ|ふる(い)|古[ふる]い|old
長|long, leader|チョウ|なが(い)|社長[しゃちょう]|company president
多|many|タ|おお(い)|多分[たぶん]|probably
少|few, a little|ショウ|すく(ない)、すこ(し)|少[すこ]し|a little
白|white|ハク|しろ(い)|白[しろ]い|white
山|mountain|サン|やま|富士山[ふじさん]|Mount Fuji
川|river|セン|かわ|川[かわ]|river
天|heaven, sky|テン|あま|天気[てんき]|weather
気|spirit, air|キ||元気[げんき]|well, lively
雨|rain|ウ|あめ|大雨[おおあめ]|heavy rain
花|flower|カ|はな|花見[はなみ]|cherry-blossom viewing
魚|fish|ギョ|さかな|魚[さかな]|fish
電|electricity|デン||電気[でんき]|electricity, light
車|car, wheel|シャ|くるま|電車[でんしゃ]|train
駅|station|エキ||東京駅[とうきょうえき]|Tokyo Station
道|road, way|ドウ|みち|道[みち]|road
店|shop|テン|みせ|店員[てんいん]|shop assistant
社|company, shrine|シャ||会社[かいしゃ]|company
食|eat, food|ショク|た(べる)|食事[しょくじ]|meal
飲|drink|イン|の(む)|飲[の]み 物[もの]|a drink
見|see|ケン|み(る)|見学[けんがく]|study visit
聞|hear, ask|ブン|き(く)|新聞[しんぶん]|newspaper
読|read|ドク|よ(む)|読書[どくしょ]|reading
書|write|ショ|か(く)|辞書[じしょ]|dictionary
話|speak, story|ワ|はな(す)|電話[でんわ]|telephone
言|say, word|ゲン、ゴン|い(う)|言葉[ことば]|word
語|language|ゴ|かた(る)|日本語[にほんご]|Japanese language
行|go|コウ、ギョウ|い(く)|銀行[ぎんこう]|bank
来|come|ライ|く(る)|来週[らいしゅう]|next week
出|exit, go out|シュツ|で(る)、だ(す)|出口[でぐち]|exit
入|enter|ニュウ|はい(る)、い(れる)|入口[いりぐち]|entrance
会|meet|カイ|あ(う)|会話[かいわ]|conversation
休|rest|キュウ|やす(む)|休[やす]み|holiday, break
立|stand|リツ|た(つ)|国立[こくりつ]|national (institution)
買|buy|バイ|か(う)|買[か]い 物[もの]|shopping
何|what||なに、なん|何時[なんじ]|what time
間|between, interval|カン、ケン|あいだ、ま|時間[じかん]|time
口|mouth|コウ|くち|人口[じんこう]|population
目|eye|モク|め|目[め]|eye
耳|ear|ジ|みみ|耳[みみ]|ear
手|hand|シュ|て|手紙[てがみ]|letter
足|foot, enough|ソク|あし、た(りる)|足[あし]|foot, leg`;

  const J = root.Japanese;
  const lines = (text) => text.trim().split('\n').map((l) => l.split('|').map((x) => x.trim()));

  // letter and color follow how Japanese railways label their lines
  const DECKS = [
    { id: 'h', name: 'Hiragana', jp: 'ひらがな', kind: 'kana', perDay: 10 },
    { id: 'k', name: 'Katakana', jp: 'カタカナ', kind: 'kana', perDay: 10 },
    { id: 'v', name: 'Words', jp: 'ことば', kind: 'word', perDay: 10 },
    { id: 'j', name: 'Kanji', jp: '漢字', kind: 'kanji', perDay: 5 },
    { id: 'm', name: 'My words', jp: '自分の', kind: 'word', perDay: 10 },
  ];

  const NOTES = [
    ...[...KANA, ...BLENDS].flatMap((k) => [
      { id: 'h:' + k, deck: 'h', jp: k, en: J.toRomaji(k) },
      { id: 'k:' + J.toKatakana(k), deck: 'k', jp: J.toKatakana(k), en: J.toRomaji(k) },
    ]),
    ...lines(WORDS).map(([jp, en, ex, exEn]) => ({ id: 'v:' + J.written(jp), deck: 'v', jp, en, ex, exEn })),
    ...lines(KANJI).map(([jp, en, on, kun, ex, exEn]) => ({ id: 'j:' + jp, deck: 'j', jp, en, on, kun, ex, exEn })),
  ];

  // One note makes several cards, as in Anki. The first is always on; the others
  // unlock once the first has been learned.
  const TEMPLATES = {
    kana: [{ id: 'read', ord: 0 }, { id: 'write', ord: 1 }],
    word: [{ id: 'read', ord: 0 }, { id: 'recall', ord: 1 }, { id: 'listen', ord: 2 }],
    kanji: [{ id: 'read', ord: 0 }, { id: 'write', ord: 1 }],
  };

  root.Decks = { DECKS, NOTES, TEMPLATES };
})(globalThis);
