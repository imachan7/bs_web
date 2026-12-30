# 「フラッシュ効果を使うとき代価を払わなければ使えない」調査メモ

対象：CB11-009（相手のスピリット1体を疲労）、CB09-X01・CB10-009【ハイパークロックアップ】（3コスト）、参考 BS50-072（2コスト。未実装。BS50_PARTS_gw.md の G50-22）。
パス略記：RV=server/src/logic/RuleValidator.ts、GE=…/GameEngine.ts、sr=shared/rules、L=…/logic。行番号は今のブランチのもの。
裁定：Q13784〜13791・Q27868（CB09_QA.md）、Q13831〜（CB10_QA.md、同内容）、Q13983〜13987（CB11_QA.md）。裁定に無い判断は「推測」と書いた。

## 1. 入口（プレイヤーの操作）11本。全部 GE の操作振り分け（GE:413〜463）を通る
「禁止」欄＝今の timedAllFlashLocked（sr/constraints.ts:1567）が効くか。

| # | 経路（GameAction） | 画面の可否 | サーバー検査 | 支払い・解決 | 禁止 |
|:--|:--|:--|:--|:--|:--|
|1| マジック castMagic | sr/handUsage.ts:432 → shared/magicTiming.ts:38 checkHandFlashTimingError | RV:1017 validateCastMagic → RV:976（985） | L/magic/cast.ts:334 doCastMagic → 531/546 resolveMagic | ○ |
|2| 【アクセル】・手札破棄などの手札効果 useHandAbility | sr/handUsage.ts:527〜 handAbilityTimingError | L/handAbilityGate.ts:62 | L/handAbility.ts:28 → keywords/accelUse.ts:185 runAccelUse | ○ |
|3| 【チェンジ】 useHandAbility | 同上（sr/handUsage.ts:576, 837） | 同上 | L/handAbility.ts:90 → keywords/change.ts:363 runChangeUse（継続 467） | ○ |
|4| 手札のマジックのバースト効果 useHandBurstEffect | sr/handUsage.ts:611 → shared/handBurstEffect.ts:11（19） | 同関数 | L/handBurstEffect.ts:58 | ○ |
|5| 入れ替え handSwapWithField | sr/handSwap.ts:184/237〜240 | 同関数 | L/handSwap.ts:198 | ○ |
|6| 《煌臨》 kourin | sr/handUsage.ts:655 → sr/kourin.ts:863 kourinCheck（681/694） | 同関数 | L/keywords/kourin.ts:335 → 402 doKourinByMode | ○ |
|7| 【神速】【ソウル神速】手札のフラッシュ召喚 summon | sr/handUsage.ts:251,292 | RV:184 validateSummon（340 validateHandFlash） | GE:640 doSummon | ○ |
|8| 【烈神速】 | 同上 | RV:679（691） | GE:1005 doResshinsokuSummon | ○ |
|9| バトル中の入れ替え召喚（BS07-022） | shared/summon.ts:330（347） | 同関数 | GE:538 doBattleSwapSummon | ○ |
|10| 起動能力（【神技】【転神】含む） activateAbility | sr/activation.ts:429→680（704）、452（借りた能力） | RV:1136（1193/1213） | L/activateAbility.ts:55（コストは172〜、flashEffect は320） | ○ |
|11a| トラッシュからのフラッシュ召喚 summonFromTrash | L/trashSummon.ts:371（候補一覧） | L/trashSummon.ts:133 validateTrashSummon | L/trashSummon.ts:384 doTrashSummon | **×** |
|11b| 【覚醒】【超覚醒】 awaken | public/src/ui/fieldCard.ts:1316 → sr/activation.ts:377 canAwaken | L/keywords/awaken.ts:8 | GE:1334 doAwaken | **×** |

## 1b. 効果で直接発揮・使用する経路（Q13786・Q13986 で代価が掛かる）

| 経路 | 場所 | 今の禁止 |
|:--|:--|:--|
| バーストの thenPay＝flash（払って発揮） | L/keywords/burst.ts:281, 338 → magic/payThenResolve.ts payMagicCostThenResolve | ○ |
| バーストマジックを無償でフラッシュ発揮 | L/keywords/burst.ts:355 付近（flashBlocked） | ○ |
| ライフ減少時の無償マジック | L/tegamotoLifeGuard.ts:141, 332（860 も） | ○ |
| 効果でマジックを「使用」（共通の useMagicByEffect、magic/effectUse.ts:35） | choice.ts:1248、handFreeSummon.ts:1342、summonOnOpponentAction.ts:155、actions/revealAction.ts:423、actions/tegamoto.ts:141、actions/moveCards.ts:291、zeroCounter.ts:296、millInterrupt.ts:105 | **×**（effectMagicUseDenial＝sr/magicUse.ts:96 は「このターン」の noFlash* だけ） |
| プロボケイション型（相手のステップ開始・終了時に払って使用） | L/magic/cast.ts:576〜621 | **×**（BS35-094 はアタックステップ開始時なので、新しい税は掛かりうる） |
| 効果で【アクセル】 | accelUse.ts:389/576/648、revealedAccel.ts:249/258（可否は sr/accelUse.ts:51） | **×** |
| 効果で【チェンジ】 | keywords/change.ts:628/649 | **×** |
| 効果で《煌臨》 | kourinByEffect.ts:149/329、handFreeSummon.ts:1090/1117、reviveCostHelpers.ts:510（negate.ts は再開） | **×** |
| 手元のマジックのフラッシュを直接解決（BS29-062） | L/actions/tegamoto.ts:227〜 fire() | **×** |
| 相手トラッシュのマジックを発揮 | keywords/accelUse.ts:385/400 resolveMagic | **×** |
| 直前のマジックをもう一度発揮 | L/magic/resolve.ts:416 | **×**（「使う」でなく再発揮。掛けるかは要判断） |
| 効果でフラッシュ効果を選んで発揮 | L/keywords/godatsu.ts:73〜 | **×** |
| 借りたフラッシュ『アタック時』 | actions/movedCardTrigger.ts:171（付与だけ。使うのは #10） | ○（#10 で見る） |

## 1c. 今の「フラッシュ効果を使えない」（BS48-039・BSC22-X03）の漏れ＝不具合の候補
Q7717/Q11776「プレイヤー対象」、Q7718/Q11777「他の効果で別のタイミングでもできない」。コードを読んだ結果で、実行テストはしていない。

| 漏れ | 根拠 | 直す場所の案 |
|:--|:--|:--|
| 【覚醒】【超覚醒】 | `grep -n Lock L/keywords/awaken.ts` が0件。効果文は「フラッシュ【覚醒】」（BS01） | validateAwaken と canAwaken |
| トラッシュのフラッシュ召喚（BSC20-006・CB04-034・CB10-067） | `grep -n 'validateHandFlash\|Lock' L/trashSummon.ts` が0件。summonDenial の flash 印は禁止を見ない | validateTrashSummon と候補一覧 |
| 効果でのマジック使用 | effectMagicUseDenial が timedAllFlashLocked を呼ばない | sr/magicUse.ts:96 の1か所 |
| 効果の【アクセル】【チェンジ】《煌臨》、直接解決（上の表の×） | `grep -rn 'timedAllFlashLocked\|timedFlashLocked' server/src shared` に該当の経路が無い | 経路ごと |

禁止はバトル中だけの期間なので、バトル外でしか起きない経路（メイン開始時・終了時）は今は実害なし（推測）。
別物：「手札のカードを使えない」battleLock（constraint）は手札だけが対象で、この表の外。

## 2. 支払いの既存の形

| 形 | 場所 | フィールドのコア | 画面で選ぶ | 掛かる時点 |
|:--|:--|:--|:--|:--|
| summonSurcharge（転召の祭壇） | shared/cost.ts:1708、L/summonSurcharge.ts | ○ | ○ effectCostPay | 召喚コストに合算／無償召喚時。**中の召喚にも掛かるので Q13786 に反する。使わない** |
| magicFreeUseSurcharge | L/magic/freeUseSurcharge.ts（全38行） | ○（螺旋の塔はリザーブのみ） | ○ askCostPay＋resume | 無償使用の宣言 |
| askCostPay（effectCostPay の選択待ち） | L/summonSurcharge.ts:〜120 | ○、sourceKeep（使う個体の残すコア）指定可 | ○ 既存の支払い画面 | 任意の時点。resume は EffectAction だけ（操作の再実行はできない） |
| effectTax on:"magic"/"accel"/"burst" ＋ withEffectTax（pay で包む） | L/effectTax.ts:29, 200 | cost の書き方次第（任意の EffectAction） | pay の確認 | **解決時**。blocksUse は使用前に canPayResolve で拒否（effectTax.ts:128〜） |
| effectTax on:"handCard" ＋ payHandCardUseTax | effectTax.ts:238、sr/handCardTax.ts | ×（リザーブだけ） | × | 使う時に自動 |
| actionTaxNegate の taxCost | L/actionTaxNegate.ts:68〜106 | ○ summonPayPlan | ○ | 相手の動作の直前 |
| pay の cost:exhaust（side:"own"） | L/actions/pay.ts:640（可否）、941（理由） | ― | スピリット選択あり | 効果の解決時。疲労させられない個体は除外される |
| アタック／ブロックの通行料（paySources を GameAction に載せる） | RV:143 validateFieldCoreBlockToll | ○（取り除けないコア・維持コアの検査込み） | ○ 宣言時 | **宣言時** |
| 起動能力の「Nコスト支払う」 | L/activateAbility.ts:172 → pay | ○ | ○ | 宣言時 |
| burst の thenPay | L/magic/payThenResolve.ts | ○ | ○ | 宣言時 |

## 3. どの形なら最小で両方載るか

| 入口 | 案 |
|:--|:--|
| 操作の11本（§1） | **GE の操作振り分け（GE:413）の手前に「この操作はフラッシュ効果か」を判定する関数1つ＋税の検査・支払い1つ**。代価は GameAction の新しい欄（例 `flashTaxPay: PaySource[]`、`flashTaxExhaustId`）で宣言と一緒に送る。通行料と同じ形。宣言時（Q13785）・原子的なので Q27868 の巻き戻しが要らない。カード自身の paySources とは欄を分ける |
| 効果で直接発揮（§1b） | 途中で選択待ちになるので askCostPay＋resume（freeUseSurcharge.ts が手本）。useMagicByEffect で1か所にまとまる。アクセル・チェンジ・煌臨は各 run 関数の入口（runAccelUse・runChangeUse・doKourinByMode。操作側と共用なので二重払いを避ける印が要る） |
| burst（thenPay・無償） | 既に effectTax on:"burst" が解決時に包むが、対象は「バースト効果」で別物。フラッシュ発揮の分は burst.ts:281/338/355 の3か所で足す（payMagicCostThenResolve の直前） |

- **3コスト**：summonPayPlan／askCostPay がそのまま使える。合算（本来のコストに+3）にせず**別払い**にすると全経路で同じになる（無償の経路もあるため。Q13784）。
  【神技】は発生源の創界神ネクサスのコアを全部除外（Q13790。sourceKeep）。使う個体は「効果が使える Lv の維持コア」を残す検査が要る（Q27868）。
- **1体疲労**：pay の cost:exhaust と同じ可否（costExhaustLocked・重疲労を除外）を共通関数で呼ぶ。いなければ宣言不可（Q13986）。選ぶのは使う側。
- **税の定義と収集**：effectTax に `on:"flashUse"` を足し、cost は判別できる2形（コア N／自分のスピリット疲労）。収集は effectTax.ts:29 の taxCosts と同じ走査だが、**handImmuneFor の除外を通さない**（Q13787・13788）。装甲も見ない。
  画面と共有するので置き場は shared（sr/handCardTax.ts と同じ理由）。「フラッシュ効果税」の新ファイルにするのがよい（推測）。
- **画面・AI**：押せない表示は sr/handUsage.ts、activatableAbilities、canAwaken、handUseDenials.ts:140。支払い UI は public/src/ui/paying.ts・payStages.ts。AI は server/src/ai/legalMoves.ts も欄を埋める必要あり。

### BS50-072 は同じ部品に乗るか
**代価の支払いと収集は乗る（コア2・フィールドのコア可）。対象の条件が違う**：フラッシュかどうかでなく「手札／手元／バーストにあるスピリットカードの効果」。判定の述語を税ごとに持てる形にすれば乗る。
バースト分は withEffectTax（on:"burst"）の「解決時に払えなければ不発」が合う（Q7971「発動はできるが効果は発揮できない」）。「重複しない」「【天界放】したターンの間・離れても残る」（Q7972）は期間つきの playerRule（effectTaxForPid、server/src/type.ts:570）側。
on:"handCard" はリザーブ払いだけなので流用しない。

## 4. 「このターンの間、召喚した個体に与える」（CB11-009-e2）
- CB11-002-e2 の形：data/cards/CB0911-p3.json:75〜、keywordPresent.ts:199（予約）→ summon.ts:1055〜1065（場に出た個体に timedEffects を付ける）。duration・whileCondition（phaseTurn attack/own）・endsOnCardSwap がそのまま使える。入れ替わり・煌臨で消える（state/timedCardSwap.ts、Q13987）。
- 中身は TimedContent（server/src/types/timedContent.ts:15〜）。今の税は無いので**1種足す**（例 `{type:"flashUseTax", cost}`。個体に付ける記録）。
- `playerRule`（effectTaxForPid）に載せると記録の宛先がプレイヤーになり、endsOnCardSwap と「個体が離れたら消える」が効かない。個体宛ての新しい中身にする。
- 読む側は board.timedEffects を走査（whileCondition・個体が場にいること・効果を失っていないか（effectsDisabled）を見る。最後の点は推測）。
- X01・10-009 は常時効果：effectTax を keyword と別エントリで書き「アタック/ブロック中」を条件にする。今の effectTax.heading は "attack" だけ（effectTax.ts:51）なのでブロック中の指定を足す必要あり。「ブロックされない」は既存の形で別エントリ。

## 5. フラッシュ効果の境目で曖昧な所

| 項目 | 状況 |
|:--|:--|
| BS48-RV005-e3 | activated の timing:"flash" だが効果文に「フラッシュ」が無い（『お互いのアタックステップ』の無償使用）。今は禁止の対象になり、税も掛かる形。全 activated(flash/flashBattle) 363件中、カード文全体に「フラッシュ」が無いのはこの1件（節単位では未確認） |
| 印の有無 | データに「フラッシュ効果か」の欄は無い。起動能力は timing が兼ねる。覚醒・神速・煌臨・flashSummonFrom*・battleSwapSummon・handSwapWithField は timing が無く、種類で判定するしかない |
| state.flashEffect | activateAbility.ts:320 は起動能力だけに立つ。判定には使えない |
| useHandBurstEffect | フラッシュのタイミングで使うが、発揮するのは「バースト効果」。対象にするか要判断 |
| 手札の onOpponentMagicUse（1件） | フラッシュでない扱い（推測） |
| メインステップで使う「フラッシュ」 | 3枚の期間は相手側にメインステップが無いので影響なし。BS50-072 も自分のターンなので相手のメインは無い |
| magicEffects の timing | フラッシュ中でも zeroCounter 等は別 timing。税の対象外扱い（推測） |

## 決める点
1. 代価を GameAction の欄で宣言時に送る（通行料型。推奨）か、宣言後に選択待ちで払う（askCostPay。操作を再実行する仕組みが要る）か。
2. 1c の漏れを先に別 PR で直すか。直すなら「フラッシュ効果の宣言か」の判定を1関数にして、禁止と税で共用できる。
3. 税が複数あるとき：全部払う（3コスト＋疲労）か。同じ税2つの重複は（裁定未確認。BS50-072 は「重複しない」）。
4. 覚醒は操作1回ごとに払う扱いでよいか（画面は何度も押せる）。
5. useHandBurstEffect、直前マジックの再発揮、BS48-RV005-e3 を対象にするか。
6. 起動能力のコストが「このスピリット疲労」のとき、同じスピリットを税の疲労に使えるか（裁定は未確認。両方は払えないと考える：推測）。
