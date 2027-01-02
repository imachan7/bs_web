// キーワード登録の単一表（サーバー・shared・画面で共有）。
// キーワードを増やすときは KEYWORD_REGISTRY に1行足すだけで、Keyword / GrantableKeyword 型・
// KEYWORDS・KEYWORD_GRANT_FORMS・LABELED_KEYWORDS・KEYWORD_VFX_MAP がすべて追従する。
// 行は名前（キー）の英字順に並べる。全員が末尾に足すと並行の PR が毎回衝突するため（2026-12-19。validate-cards が検査する）

// キーワード付与（kind:"keywordGrant"）の形（#1274。validate-cards がこの分類で検査する）
//   engine   ＝実挙動をエンジンが保持判定（spiritHasKeyword 等）で実行する。ラベル付与だけで効く
//   paired   ＝実挙動は素持ちカードの個別記述。effectGrant（granted.keywordBody）等で実挙動も配るペアが要る
//   labelOnly＝参照専用か、手札・トラッシュ等場の外でしか意味を持たない。付与しても効かない
export type KeywordGrantForm = "engine" | "paired" | "labelOnly"

// キーワードごとの専用演出スタイル定義
export type KeywordVisualStyle =
    | "clash"
    | "ambush"
    | "batto"
    | "speed"
    | "gale"
    | "curse"
    | "crush"
    | "awaken"
    | "holy"
    | "assault"
    | "shield"
    | "radiance"
    | "soul"
    | "chain"

export interface KeywordVfxDef {
    caption: string
    color: string
    style: KeywordVisualStyle
}

export interface KeywordEntry {
    label: string
    grant: KeywordGrantForm
    // true＝効果エントリの keyword ラベルで保持判定（LABELED_KEYWORDS。Lv条件を尊重）
    labeled?: true
    // 演出の帯定義（省略時は帯を出さない）
    vfx?: KeywordVfxDef
}

export const KEYWORD_REGISTRY = {
    // 挙動は handActivated＋redirectUsedMagic to:"tegamoto"。「持つ」判定は hasAccel 軸（#1514）
    accel: { label: "アクセル", grant: "labelOnly", labeled: true, vfx: { caption: "手札から使って手元に置く", color: "#E6A635", style: "speed" } },
    // SD50（F5054-1）。挙動は triggered（onAttack）の sequence（手札→手元→if(lastMoved) 自身手札戻し＋手元からその1枚を無償召喚）。【オンステージ】とは別枠（Q17090〜Q17092）
    aikatsuOnstage: { label: "アイカツオンステージ", grant: "labelOnly", labeled: true, vfx: { caption: "衣装を手元に置き入れ替えて召喚", color: "#E6A635", style: "speed" } },
    // SD50（#2354）。挙動は各カードの triggered／activated（自身の[ソウルコア]をトラッシュに置く pay）
    appeal: { label: "アピール", grant: "labelOnly", labeled: true },
    armor: { label: "装甲", grant: "engine", vfx: { caption: "指定色の効果無効", color: "#C6D3DE", style: "shield" } },
    // CB05（FC5-1）。handActivated（cost:{present:true}）の pay（系統持ち自スピリット1体手札戻し→自身を1コスト召喚）。Q1159〜Q1161
    armorShinka: { label: "アーマー進化", grant: "labelOnly", labeled: true, vfx: { caption: "手札に戻し1コストで召喚", color: "#E07A2B", style: "awaken" } },
    awaken: { label: "覚醒", grant: "engine", vfx: { caption: "コア集結", color: "#D94A32", style: "awaken" } },
    batto: { label: "抜刀", grant: "labelOnly", labeled: true, vfx: { caption: "一閃・ブレイヴ展開", color: "#E2B857", style: "batto" } },
    bofu: { label: "暴風", grant: "paired", vfx: { caption: "疾風疲労", color: "#2F9E5A", style: "gale" } },
    // BS29（Q906〜Q917）。挙動は keywords/bunsan.ts
    bunsan: { label: "分散", grant: "labelOnly", vfx: { caption: "マジックの対象を増やす", color: "#E6A635", style: "awaken" } },
    // 挙動は action:"bunshin"＋keywords/bunshin.ts
    bunshin: { label: "分身", grant: "labelOnly", labeled: true, vfx: { caption: "分身スピリット展開", color: "#36A868", style: "speed" } },
    // BS18-X01。【転召】を含む（KEYWORD_INCLUDES）。バースト召喚時のみ転召（BURST.md §7.4）
    burstTensho: { label: "バースト転召", grant: "labelOnly", vfx: { caption: "バースト継承召喚", color: "#D95A3A", style: "soul" } },
    // SD53。挙動は flashSummonFromHand（payment:"normal", ownCost, phaseTurn 相手アタックステップ。Q1235〜Q1239）
    buryokuKainyu: { label: "武力介入", grant: "labelOnly", labeled: true, vfx: { caption: "相手アタックステップに独自コストで召喚", color: "#2F80C7", style: "ambush" } },
    // CB16（Q1416〜Q1425）。自分のアタックステップ開始時の step エントリ＋action:"ikkidachi"（chooser:"self"）。【一騎打】としては扱わない
    bushido: { label: "武士道", grant: "labelOnly", labeled: true, vfx: { caption: "自分が指定してBP比べ", color: "#D9432F", style: "clash" } },
    // CB07-056（FCB07-1）。Lv2フラッシュの起動効果（手札スピリット破棄→そのLv1BP以下の相手スピリット/アルティメット破壊）
    cardSlash: { label: "カードスラッシュ", grant: "labelOnly", labeled: true, vfx: { caption: "手札を破棄しLv1BP以下を破壊", color: "#E05232", style: "crush" } },
    // CB09〜。挙動は triggered（onAttack）の pay（自身手札戻し）→ sequence（手札から指定名を無償召喚＋BP5000以下の相手すべて破壊。Q1194〜Q1198）
    castOff: { label: "キャストオフ", grant: "labelOnly", labeled: true, vfx: { caption: "手札に戻しライダーフォームを無償召喚", color: "#E05232", style: "speed" } },
    // BS54-X03・BS55-X05（TENSEI_LATTER.md §4・Q8552）。挙動は triggered（oncePerGameByKeyword:"cBreak"＋spendCount）
    cBreak: { label: "Cブレイク", grant: "labelOnly", labeled: true, vfx: { caption: "カウントを減らしてゲーム中1回の効果を発揮", color: "#8C4CC2", style: "soul" } },
    // 挙動は handActivated（action.type:"change"）＋keywords/change.ts。SD42（Q1137〜Q1144）。【アクセル】とは別枠
    change: { label: "チェンジ", grant: "labelOnly", labeled: true, vfx: { caption: "効果発揮後に入れ替え", color: "#E05232", style: "speed" } },
    // 26系。triggered（onBattleEnd）の keyword ラベル
    chimei: { label: "地鳴", grant: "labelOnly", labeled: true, vfx: { caption: "大地振動", color: "#B87A3A", style: "clash" } },
    // BS43-RVX01。回数上限のないバトル終了時のネクサス疲労回復＋相手ライフ1減少（挙動は triggered onBattleEnd）
    chokyoshu: { label: "超強襲", grant: "labelOnly", labeled: true, vfx: { caption: "ネクサス疲労で回復・ライフ1減少", color: "#D9662F", style: "assault" } },
    // CB02（FC2-1a）。triggered（onAttack／onBlock）の pay（自身手札戻し→手札無償召喚）。Q1120〜Q1126
    choshinka: { label: "超進化", grant: "labelOnly", labeled: true, vfx: { caption: "手札に戻し完全体へ超進化", color: "#E05A2B", style: "awaken" } },
    // SD51。挙動は pay（cost: takeGrandwalkerCores pick color 赤/紫 to:"self"）。【界放】とは別枠
    choukaihou: { label: "超界放", grant: "labelOnly", labeled: true, vfx: { caption: "赤/紫の創界神のコアを置いて発揮", color: "#E6A635", style: "awaken" } },
    // 挙動は triggered（onAttack/onBlock・封印中・疲労相手スピ1手札戻しでライフ1減＋ボイド1ずつ神皇/十冠。Q16832〜Q16834）
    choyaku: { label: "跳躍", grant: "labelOnly", labeled: true, vfx: { caption: "バウンスでライフ減＆コアブースト", color: "#5EB870", style: "speed" } },
    // 宣言レコードを持つが Lv 条件を尊重するため labeled:true
    clash: { label: "激突", grant: "engine", labeled: true, vfx: { caption: "相手は可能ならブロック", color: "#D9432F", style: "clash" } },
    // CB09〜。挙動は triggered（onAttack）の pay（自身のソウルコアをリザーブへ）→ timedEffect（unblockable。whileEntry:true・endsOnCardSwap:true。Q1199〜Q1201）
    clockUp: { label: "クロックアップ", grant: "labelOnly", labeled: true, vfx: { caption: "ソウルコアを戻しクロックアップ以外を突破", color: "#3A9BDC", style: "speed" } },
    // BS14-062 等の参照側のみ（所持カードはプールに存在しない）
    daifunsai: { label: "大粉砕", grant: "paired", vfx: { caption: "大規模デッキ破棄", color: "#3695E6", style: "crush" } },
    // BS41-X06。挙動は triggered（onKourin）の moveKourinOrigin（field nexus→spread kourinOrigin）＋destroy
    daikoukai: { label: "大煌海", grant: "labelOnly", labeled: true, vfx: { caption: "ネクサスを煌臨元に追加し破壊", color: "#2F80C7", style: "awaken" } },
    // BS41-CP09。【強襲】とは別枠（KEYWORD_INCLUDES に入れない）。回数上限・使用回数も【強襲】と別に数える
    daikyoshu: { label: "大強襲", grant: "paired", vfx: { caption: "ネクサス疲労で回復・5枚破棄", color: "#D9662F", style: "assault" } },
    // BS54-X01（Q8546）。疲労状態（重疲労含む）の間は相手の効果を受けず、疲労状態から重疲労させてアタックできる
    daitsuigeki: { label: "大追撃", grant: "engine", vfx: { caption: "疲労中は無敵・重疲労で再アタック", color: "#D94A32", style: "assault" } },
    // SD52・SD54（Q1232〜Q1234）。指定コスト以下の相手の効果すべて（全種別・バースト含む）を受けない
    danmaku: { label: "弾幕", grant: "engine", vfx: { caption: "指定コスト以下の全効果無効", color: "#F2F7FB", style: "shield" } },
    // BS27。triggered（onBattleStart）の placeUnder＋keywordCountBonus（keywords/dokuba.ts）
    dokuba: { label: "毒刃", grant: "labelOnly", labeled: true, vfx: { caption: "相手の下に札を仕込む", color: "#8A4FBF", style: "ambush" } },
    // 挙動は globalConstraint（battleLockWhileBattling lock:"handCards"、braveBothSlots 神皇）と CP01 の consecutiveAttack。表示だけの印
    doubleDrive: { label: "ダブルドライブ", grant: "labelOnly", labeled: true, vfx: { caption: "左右に神皇が合体しているときの効果", color: "#C9A227", style: "speed" } },
    // BSC35。挙動は immunityGrant（condition selfHasSoulCore・nameIncludes 2名。【ソロパート】と同じ仕組み）
    duetPart: { label: "デュエットパート", grant: "labelOnly", labeled: true, vfx: { caption: "ソウルコアで2名を守る", color: "#E0679A", style: "shield" } },
    // 挙動は triggered（destroy＋directAttack→atBattleEnd onlyIfBlocked の lifeCrush destroyedThisBattle。Q6272）
    ensouha: { label: "炎走破", grant: "labelOnly", labeled: true, vfx: { caption: "破壊＆指定アタック後にライフ減少", color: "#E05232", style: "crush" } },
    // P17-EXG01〜06（Q18056〜Q18096）。挙動は activated（oncePerGameByKeyword:"exDrive"＋pay excludeDeckAndTrash）
    exDrive: { label: "EXドライブ", grant: "labelOnly", labeled: true, vfx: { caption: "デッキとトラッシュを除外して発揮", color: "#D9662F", style: "soul" } },
    // 26系。activated（main）の keyword ラベル（summonedBy:"fchange"）
    fchange: { label: "Fチェンジ", grant: "labelOnly", labeled: true, vfx: { caption: "フラッシュ交代", color: "#D4A64A", style: "speed" } },
    // CB14。挙動は triggered／activated＋pay（moveSoulCore self→trash）。【アピール】とは別枠
    feverAppeal: { label: "フィーバーアピール", grant: "labelOnly", labeled: true },
    // 挙動は triggered（onAttack/onBlock）の sequence（revealOpen→moveCards exhausted summonedBy:"friend"。#1557）
    friend: { label: "フレンド", grant: "labelOnly", labeled: true, vfx: { caption: "オープンして疲労召喚", color: "#E0679A", style: "speed" } },
    funsai: { label: "粉砕", grant: "engine", vfx: { caption: "相手デッキ破棄", color: "#2F80C7", style: "crush" } },
    // トラッシュのカード静的判定のみ。「フィールドに残る」と同時発揮（BS09_PLAN.md §3）
    fushi: { label: "不死", grant: "labelOnly", vfx: { caption: "トラッシュからの蘇生", color: "#8C4CC2", style: "soul" } },
    // 挙動は moveSoulCore to:"life"（Q988）＋keywords/fuuin.ts（#1503）。派生《神速封印》等もこのラベル（Q992）
    fuuin: { label: "封印", grant: "labelOnly", labeled: true, vfx: { caption: "ソウルコアをライフに置く", color: "#E6A635", style: "soul" } },
    // BS50-010（Q7901）。挙動は effectGrant（onAttack の opponentMustBlock と onBlockerGone の lifeCrush）。表示だけ。【激突】とは別枠
    gekitotsuX: { label: "激突X", grant: "labelOnly", labeled: true, vfx: { caption: "相手は可能ならブロックし、消滅/破壊でライフ減少", color: "#D9432F", style: "clash" } },
    // 挙動は triggered（onAttack/onBlock）の godatsu（keywords/godatsu.ts。Q6299〜Q6304）
    godatsu: { label: "強奪", grant: "labelOnly", labeled: true, vfx: { caption: "相手の手札のマジックを奪って発揮", color: "#2F80C7", style: "ambush" } },
    // BSC33。挙動は triggered（onAttack）の pay（自身を手札に戻す）→ moveCards（系統「神衣装」指定名を1コスト召喚。Q12277・Q12278）
    grandstage: { label: "グランステージ", grant: "labelOnly", labeled: true, vfx: { caption: "神衣装と入れ替えて召喚", color: "#E6A635", style: "speed" } },
    // BS55（Q25749〜Q25778）。手札のマジックを、条件を満たしたときにコストを支払わずに使用する（ターンに1回はプレイヤーごと）。挙動は logic/hadou.ts
    hadou: { label: "覇導", grant: "labelOnly", labeled: true, vfx: { caption: "条件達成で手札から無償使用", color: "#D9662F", style: "awaken" } },
    // BS12。【装甲】とは別枠（KEYWORD_INCLUDES に入れない。2026-09-03 ユーザー確認）。ブレイヴ効果も防ぐ
    heavyArmor: { label: "重装甲", grant: "engine", vfx: { caption: "指定色の効果完全無効", color: "#DCE6EF", style: "shield" } },
    // 封印中のアタック時に blockableWhileRested 付与＋バトル終了時に1コスト支払いで回復（Q5829・Q5830）
    hishou: { label: "飛翔", grant: "labelOnly", labeled: true, vfx: { caption: "バトル終了時1コストで回復", color: "#5EB870", style: "speed" } },
    // 挙動は triggered（onAttack）の sequence（revealOpen→lifeCrush→moveCards dest:"hand"。Q6063）
    hogeki: { label: "砲撃", grant: "labelOnly", labeled: true, vfx: { caption: "オープンした神皇/十冠の数だけライフ減少", color: "#E05232", style: "crush" } },
    // BS40（SD37-X01）。【砲撃】とは別枠（KEYWORD_INCLUDES に入れない。Q16845）。挙動は triggered の revealOpen＋lifeCrush
    hogekiZeroshiki: { label: "砲撃零式", grant: "labelOnly", labeled: true, vfx: { caption: "煌臨中オープンしてライフ減少", color: "#E05232", style: "crush" } },
    hyoheki: { label: "氷壁", grant: "paired", vfx: { caption: "相手マジック無効", color: "#88C5E8", style: "shield" } },
    // CB09-009。挙動は triggered（onAttack・ライフ3以下）の swapSelfWithZone（手札の指定名と回復状態で入れ替え。Q13669）
    hyperCastOff: { label: "ハイパーキャストオフ", grant: "labelOnly", labeled: true, vfx: { caption: "ハイパーフォームと回復状態で入れ替え", color: "#E6A635", style: "awaken" } },
    // 相手のスタートステップの step エントリ＋action:"ikkidachi"（keywords/ikkidachi.ts）
    ikkidachi: { label: "一騎打", grant: "labelOnly", labeled: true, vfx: { caption: "相手が指定してBP比べ", color: "#D9432F", style: "clash" } },
    // CB05（FC5-1）。handActivated（cost:{present:true}・turn:"own"）の pay（成熟期2体手札戻し→自身を無償召喚）。Q1162〜Q1163
    jogressShinka: { label: "ジョグレス進化", grant: "labelOnly", labeled: true, vfx: { caption: "2体を手札に戻し無償召喚", color: "#2F80C7", style: "awaken" } },
    // 挙動は step（step:"each", beforeStepAction:true）の removeCores（Q5937〜Q5939）
    jubaku: { label: "呪縛", grant: "labelOnly", labeled: true, vfx: { caption: "各ステップ開始時にコアをトラッシュへ", color: "#8A4FBF", style: "ambush" } },
    jugeki: { label: "呪撃", grant: "engine", vfx: { caption: "バトル後 破壊の呪い", color: "#8F4FC4", style: "curse" } },
    // 挙動は step（step:"each", beforeStepAction:true）の return（Q12084）
    juka: { label: "呪歌", grant: "labelOnly", labeled: true, vfx: { caption: "各ステップ開始時に相手をデッキ下へ", color: "#B57AE0", style: "curse" } },
    // 実挙動は revive.ts が保持判定で合成（#1274）
    jumetsugeki: { label: "呪滅撃", grant: "engine", vfx: { caption: "ライフ貫通の呪い", color: "#A24FD4", style: "curse" } },
    // BS32-031〜。挙動は targetRedirect（to:"summoned", summonFrom:"hand", keyword:"kagemusha"）
    kagemusha: { label: "影武者", grant: "labelOnly", labeled: true, vfx: { caption: "手札から召喚し対象を付け替え", color: "#5A6B8A", style: "speed" } },
    // BS44〜。挙動は pay（cost: takeGrandwalkerCores to:"self"）。【小界放】とは別枠
    kaihou: { label: "界放", grant: "labelOnly", labeled: true, vfx: { caption: "創界神のコアを置いて発揮", color: "#E6A635", style: "awaken" } },
    // SD52（F5054-4）。挙動は handSwapOnEvent（ownSpiritAttackOrBlock・posture:"refreshed"・turnLimit playerByKeyword:"kansou"）。Q1219〜Q1231
    kansou: { label: "換装", grant: "labelOnly", labeled: true, vfx: { caption: "アタック/ブロック時に手札から回復入れ替え", color: "#E6A635", style: "speed" } },
    // BS32。挙動は triggered の pay→activateBurstIgnoringCondition
    kido: { label: "起導", grant: "paired", labeled: true, vfx: { caption: "Sバーストをただちに発動", color: "#D9432F", style: "clash" } },
    // BSC33-039。挙動は triggered（onSummon・oncePerGameByName）の placeGrandwalkerCores（all:true・count:2。Q12282）
    kiganka: { label: "祈願歌", grant: "labelOnly", labeled: true, vfx: { caption: "プロデューサー創界神すべてにコア追加", color: "#E6A635", style: "radiance" } },
    // BS42-CP04〜09。挙動は step（attack/own・selfHasSoulCore）の kourinByEffect（soul:"asPrinted"・condition:"asPrinted"。Q6855〜Q6875）
    kiseki: { label: "輝跡", grant: "labelOnly", labeled: true, vfx: { caption: "ソウルコアがあれば手札から煌臨", color: "#E6A635", style: "radiance" } },
    // BS41-CP02。挙動は triggered（onAttack）の keyword ラベル。条件は ownTrashOnlySymbolColor＋ownTrashColorSymbolsAtLeast（Q6662）
    // SJ18-02・03。挙動は triggered（onAttack）の pay（moveSoulCore to:"life"）→このバトルの間コスト6として扱う（Q18746・Q18748）
    kisekiFuuin: { label: "輝石封印", grant: "labelOnly", labeled: true, vfx: { caption: "ソウルコアをライフに置きコスト6として扱う", color: "#E6A635", style: "radiance" } },
    kisekiOugiChi: { label: "輝石奥義・地", grant: "labelOnly", labeled: true, vfx: { caption: "トラッシュが指定色シンボルのみで発揮", color: "#5E9E47", style: "radiance" } },
    // BS40-CP01〜03。挙動は triggered（onAttack）の keyword ラベル。条件は ownFieldOnlySymbolColor＋ownColorSymbolsAtLeast（KOURIN.md §6 F10）
    kisekiOugiTen: { label: "輝石奥義・天", grant: "labelOnly", labeled: true, vfx: { caption: "指定色シンボルのみで発揮", color: "#C9A227", style: "radiance" } },
    kobo: { label: "光芒", grant: "engine", vfx: { caption: "使用マジック回収", color: "#E8C24E", style: "radiance" } },
    // BS43-X02。挙動は kind:"coreCap"（相手スピリットのコア上限2個・超過分はリザーブへ。Q7025〜Q7026・Q7032・Q30234）
    kokuuiki: { label: "虚空域", grant: "labelOnly", labeled: true, vfx: { caption: "相手スピリットのコアを2個以下に制限", color: "#8A4FBF", style: "curse" } },
    // BS52〜BS53（裏の7枚）。挙動は kind:"kongenKaiki"（logic/kongenKaiki.ts。TENSEI.md §6・Q1369〜Q1372・Q31613）
    kongenKaiki: { label: "根幻回帰", grant: "labelOnly", vfx: { caption: "相手の効果で離れるとき裏返して配置", color: "#5A8CC8", style: "awaken" } },
    // BS43-X01。挙動は activated（flashBattle・selfAttacking）の pay（煌臨元「ジークフリード」無償召喚）→ライフ→リザーブ
    koryuha: { label: "煌龍覇", grant: "labelOnly", labeled: true, vfx: { caption: "煌臨元を召喚しライフを削る", color: "#D93B3B", style: "clash" } },
    // BS40-CP01〜03。挙動は kind:"kourinSoulToLife"（《煌臨》の[ソウルコア]をライフに置ける。KOURIN.md §6 F5）
    koufuuin: { label: "煌封印", grant: "labelOnly", labeled: true, vfx: { caption: "煌臨のソウルコアをライフに置く", color: "#E6A635", style: "soul" } },
    // BS41-CP04。【激突】とは別枠（KEYWORD_INCLUDES に入れない）。挙動は opponentMustBlock＋onBlocked の kourinByEffect
    kouGekitotsu: { label: "煌激突", grant: "labelOnly", labeled: true, vfx: { caption: "ブロック強制＆ブロック時に煌臨", color: "#E8563A", style: "clash" } },
    // BS43-033。挙動は activated（flashBattle・selfAttacking）の pay 2コスト→回復＋相手1体疲労
    kouhishou: { label: "煌飛翔", grant: "labelOnly", labeled: true, vfx: { caption: "2コストで回復し相手を疲労", color: "#5EB870", style: "speed" } },
    // BS40（SD37）。【砲撃】とは別枠（KEYWORD_INCLUDES に入れない）。挙動は triggered の revealOpen＋lifeCrush
    kouhogeki: { label: "煌砲撃", grant: "labelOnly", labeled: true, vfx: { caption: "煌臨中オープンしてライフ減少", color: "#E05232", style: "crush" } },
    // BS43-019。挙動は step（step:"each", beforeStepAction:true）の removeCores＋【煌臨中】消滅時ライフ→トラッシュ
    koujubaku: { label: "煌呪縛", grant: "labelOnly", labeled: true, vfx: { caption: "各ステップ開始時にコアをトラッシュへ", color: "#8A4FBF", style: "ambush" } },
    // BS40（BS40-X01）。【覚醒】とは別枠（Q6443。KEYWORD_INCLUDES に入れない）。挙動は activated の pay(moveSoulCore)
    koukakusei: { label: "煌覚醒", grant: "labelOnly", labeled: true, vfx: { caption: "トラッシュのソウルコアを置き破壊・回復", color: "#D94A32", style: "awaken" } },
    // BS43-039。【起導】とは別枠（Q6948・Q6949。KEYWORD_INCLUDES に入れない）。挙動は triggered（onKourin）の activateBurstIgnoringCondition（via は付けない）
    koukidou: { label: "煌起導", grant: "paired", labeled: true, vfx: { caption: "Sバーストをただちに発動", color: "#D9432F", style: "clash" } },
    // SD41-X01。挙動は triggered（onKourin）の moveCards（from:"trash", dest:"summon", pay:"free", picksOptional:true, picks: コスト0/1/3/6/9。Q16916）
    koureijutsu: { label: "煌霊術", grant: "labelOnly", labeled: true, vfx: { caption: "トラッシュからコスト別に無償召喚", color: "#8A4FBF", style: "awaken" } },
    // 《煌臨》を持つ＝kind:"kourin" エントリを持つ（保持判定は level.ts の cardHasKourin。付与するカードは無く、付与しても重ねる手順は生まれない）
    kourin: { label: "煌臨", grant: "labelOnly" },
    // BS42-X05。挙動は activated（flashBattle・whileKourin）の pay(moveCards sameCost:4) → swapOpponentSteps（Q6817・Q6818）
    kourinKakumei: { label: "煌革命", grant: "labelOnly", labeled: true, vfx: { caption: "相手のリフレッシュとアタックを入れ替え", color: "#D93B3B", style: "awaken" } },
    // SD39-X01。挙動は triggered（onKourin）の keyword ラベル（煌転装）
    kouTensou: { label: "煌転装", grant: "labelOnly", labeled: true, vfx: { caption: "系統指定でブレイヴを煌転装", color: "#E8B84B", style: "radiance" } },
    // BS43-X03。挙動は targetRedirect（to:"summoned", summonFrom:"kourinOrigin"。BS43_PARTS.md §7.3）
    kouutsusemi: { label: "煌空蝉", grant: "labelOnly", labeled: true, vfx: { caption: "煌臨元を召喚し対象を付け替え", color: "#36A868", style: "speed" } },
    // BS41-045。挙動は constraintGrant（whileKourin・回復状態の【煌臨中】スピリットすべてに相手の効果耐性）
    kouyousai: { label: "煌要塞", grant: "labelOnly", labeled: true, vfx: { caption: "回復中の煌臨スピリットに完全耐性", color: "#6A9EC7", style: "shield" } },
    // 数値の加算は keywords/kyoka.ts
    kyoka: { label: "強化", grant: "engine", vfx: { caption: "BP破壊上限・効果増幅", color: "#D95932", style: "awaken" } },
    // SD58（Q17302〜Q17306）。挙動は triggered（onAttack）の sequence（revealOpen 1→moveCards dest:"summonOrPlace" summonedBy:"kyomei"。F5558-16）
    kyomei: { label: "共鳴", grant: "labelOnly", labeled: true, vfx: { caption: "オープンして召喚/配置", color: "#E0679A", style: "speed" } },
    // SD58（Q17308）。挙動は triggered（onAttack）の sequence（revealOpen 2→moveCards dest:"summonOrPlace" summonedBy:"kyomeihou"。F5558-16）
    kyomeihou: { label: "共鳴砲", grant: "labelOnly", labeled: true, vfx: { caption: "2枚オープンして召喚/配置", color: "#D9432F", style: "speed" } },
    // keywordGrant はペア必須。期間付与だけは TIMED_KEYWORD_GRANT_FORMS で engine 上書き
    kyoshu: { label: "強襲", grant: "paired", vfx: { caption: "ネクサス疲労で回復", color: "#D9662F", style: "assault" } },
    // 26系。triggered（onBattleEnd）の keyword ラベル
    kyoso: { label: "響走", grant: "labelOnly", labeled: true, vfx: { caption: "疾走連動", color: "#32A663", style: "speed" } },
    levelup: { label: "レベルアップ", grant: "labelOnly", labeled: true, vfx: { caption: "レベル上限解放", color: "#E2B857", style: "awaken" } },
    // BSC35。挙動は constraintGrant（condition selfInBattle）＋triggered（onAttack/onBlock）の refresh
    loveMeZone: { label: "ラブミーゾーン", grant: "labelOnly", labeled: true, vfx: { caption: "バトル中2名を守り相方を回復", color: "#E0679A", style: "shield" } },
    // 26系。activated（flashBattle）の keyword ラベル
    majutsu: { label: "魔述", grant: "labelOnly", labeled: true, vfx: { caption: "魔導詠唱", color: "#D9B042", style: "radiance" } },
    // kobo.ts の hasKeywordAtLevel が継続付与も見る
    makobo: { label: "魔光芒", grant: "engine", vfx: { caption: "魔力のマジック回収", color: "#B57AE0", style: "radiance" } },
    // 26系。kind:"meisai"（tryMeisaiToll で実適用時のみ支払い）
    meikaihou: { label: "冥界放", grant: "labelOnly", labeled: true, vfx: { caption: "創界神のコアを置いて発揮", color: "#8C4CC2", style: "awaken" } },
    meisai: { label: "迷彩", grant: "labelOnly", labeled: true, vfx: { caption: "対象選択耐性", color: "#6A9E7D", style: "shield" } },
    // SD51-X02。挙動は activated（flash）の chooseActionMode（疲労破壊／赤・紫の創界神コア2個を自身に置き無色でブレイヴ全破壊）。【界放】とは別枠
    mekkaihou: { label: "滅界放", grant: "labelOnly", labeled: true, vfx: { caption: "赤/紫の創界神のコアを置いて発揮", color: "#9B4DCA", style: "awaken" } },
    // SD50-014（F5054-1）。挙動は triggered（onAttack）の chooseActionMode（《煌臨》または【アイカツオンステージ】と同形の入れ替え召喚。Q17088〜Q17092）
    moonOnTheStage: { label: "ムーンオンザステージ", grant: "labelOnly", labeled: true, vfx: { caption: "煌臨または衣装と入れ替えて召喚", color: "#E6A635", style: "speed" } },
    // 保持は Lv 条件のみで判定し selfHasSoulCore を読まない（2026-12-14 ユーザー回答）
    mugenba: { label: "無限刃", grant: "labelOnly", labeled: true, vfx: { caption: "ソウルコアの刃", color: "#D4A64A", style: "batto" } },
    // SD40-X01。挙動は triggered（onAttack）の directAttack（battleOpponentLeftEffectId）＋battleWon（perBattleOpponentLeft。Q16896〜Q16899）
    mugenEn: { label: "無限焔", grant: "labelOnly", labeled: true, vfx: { caption: "指定アタック撃破でライフ貫通＆回復", color: "#D9432F", style: "clash" } },
    // 挙動は pay のコスト lineUp＋keywords/myUnit.ts
    myUnit: { label: "マイユニット", grant: "labelOnly", labeled: true, vfx: { caption: "隣に並べて発揮", color: "#E0679A", style: "radiance" } },
    // SD47-002。挙動は swapReserveSoulCoreWithLifeCore（keywords/fuuinGate.ts の applyNazoFuuin）。《封印》として扱い、ライフ増減・バーストは起きない（Q17030・Q17031）
    nazofuuin: { label: "謎封印", grant: "labelOnly", labeled: true, vfx: { caption: "リザーブのソウルコアとライフを入れ替える", color: "#E6A635", style: "soul" } },
    // SD54（F5054-21）。挙動は swapWithHand（refreshed:true・phaseTurn:"any"・beforeSwap・keyword:"ntd"）。Q1246〜Q1259
    ntd: { label: "NT-D", grant: "labelOnly", labeled: true, vfx: { caption: "シンボル2つ以上の場で回復入れ替え", color: "#E05232", style: "awaken" } },
    // BS51（#2525）。挙動は flashSummonFromHand（payment:"reserveOrGrandwalker"）。【神速】としては扱わない（Q1026〜Q1028）
    onsoku: { label: "音速", grant: "labelOnly", labeled: true, vfx: { caption: "創界神のコアでフラッシュ召喚", color: "#3FA7A0", style: "speed" } },
    // 起動効果（activated の attackInstead）に付ける
    onstage: { label: "オンステージ", grant: "labelOnly", labeled: true, vfx: { caption: "入れ替えて召喚", color: "#D4A64A", style: "speed" } },
    // SD52（Q1213〜Q1218）。指定コスト以下の相手の効果すべて（全種別・バースト含む）を受けない
    psArmor: { label: "PS装甲", grant: "engine", vfx: { caption: "指定コスト以下の全効果無効", color: "#F2F7FB", style: "shield" } },
    // 挙動は activated（flashBattle・1コスト支払いで神皇1回復＋fromMaxCoresSelf 動的ブロック不可。Q6288〜Q6290）
    raihishou: { label: "雷飛翔", grant: "labelOnly", labeled: true, vfx: { caption: "1コストで神皇回復＆ブロック不可", color: "#5EB870", style: "speed" } },
    // 挙動は flashSummonFromHand（costAs:4, payment:"normal", condition.soulCoreIn。Q6287・Q6291）
    raishinsoku: { label: "雷神速", grant: "labelOnly", labeled: true, vfx: { caption: "封印時・コスト4で急襲召喚", color: "#36C269", style: "ambush" } },
    // 26系。activated（flash）の openAwakenMode
    reawaken: { label: "Re覚醒", grant: "labelOnly", vfx: { caption: "再覚醒", color: "#D95638", style: "awaken" } },
    // CB14-047・048。「【リフレクトムーン】を持つ」と参照される名前
    reflectMoon: { label: "リフレクトムーン", grant: "labelOnly", labeled: true },
    // BS31-X01。挙動は triggered の pay→action:"renjin"
    renjin: { label: "連刃", grant: "labelOnly", vfx: { caption: "相手は可能なら2体でブロック", color: "#D9432F", style: "clash" } },
    // BS41-X01。挙動は activated（flash・whileAttacking）の pay(moveKourinOrigin)→extraTurnAfterThis（sameTurn:"once"。Q6624〜Q6627）
    renpa: { label: "連覇", grant: "labelOnly", labeled: true, vfx: { caption: "煌臨元破棄で追加ターン", color: "#D9432F", style: "awaken" } },
    // Q774・Q775：シンボルの有無を問わずその Lv で持つ
    rensa: { label: "連鎖", grant: "labelOnly", labeled: true, vfx: { caption: "混色シンボル連動", color: "#D4A64A", style: "chain" } },
    // BS16-X03。【神速】とは別枠
    resshinsoku: { label: "烈神速", grant: "labelOnly", vfx: { caption: "手札から烈風急襲", color: "#36C269", style: "ambush" } },
    // 【連鎖】とは別枠（Q16785・Q28126・Q5642）
    rokutenRensha: { label: "六天連鎖", grant: "labelOnly", labeled: true, vfx: { caption: "多色シンボル連鎖", color: "#D4A64A", style: "chain" } },
    // BS47。挙動は triggered（revealOpen 1→moveCards 光導手札→残りデッキ下→if revealedAddedToHand）
    seidoku: { label: "星読", grant: "labelOnly", labeled: true, vfx: { caption: "デッキ上1枚をオープンし光導を回収", color: "#E6C14F", style: "radiance" } },
    // BS49〜。挙動は pay（cost: takeGrandwalkerCores minColors:6 to:"ownSpirit"）。【界放】とは別枠（【界放】として扱わない）
    seikaihou: { label: "星界放", grant: "labelOnly", labeled: true, vfx: { caption: "6色創界神のコアを置いて発揮", color: "#E6C245", style: "awaken" } },
    seimei: { label: "聖命", grant: "paired", vfx: { caption: "ライフ回復", color: "#E0B642", style: "holy" } },
    // BS40。挙動は heavyExhaust（重疲労済みは対象外 Q590・疲労状態は対象可 Q591・【強化】で体数増 Q1110）
    senpu: { label: "旋風", grant: "labelOnly", labeled: true, vfx: { caption: "相手を重疲労させる", color: "#2F9E5A", style: "gale" } },
    // BSC28-X03。挙動は constraintGrant の condition ownDistinctTeamSpiritsAtLeast
    shikiRensa: { label: "詩姫連鎖", grant: "labelOnly", labeled: true, vfx: { caption: "異なるチームで連鎖", color: "#E0679A", style: "chain" } },
    // 挙動は fieldEvent（anySpiritAttacked）の timedEffect blockCost lifeCoreToVoid（Q6284）
    shingeki: { label: "神撃", grant: "labelOnly", labeled: true, vfx: { caption: "ライフ1個ボイドでブロック", color: "#8A4FBF", style: "clash" } },
    // 本体は mustBlockGrant／opponentMustBlock（付与分も含め spiritHasLabeledKeyword で判定）
    shinGekitotsu: { label: "真・激突", grant: "paired", labeled: true, vfx: { caption: "可能ならば必ずブロック", color: "#E8563A", style: "clash" } },
    // 手札とトラッシュから系統「神皇」のスピリット1枚ずつを無償召喚（Q6285）
    shingun: { label: "神軍", grant: "labelOnly", labeled: true, vfx: { caption: "手札とトラッシュから召喚", color: "#8A4FBF", style: "awaken" } },
    // SD47-X03。挙動は triggered（onBattleEnd・heading:"attack"）の chooseActionMode（1コスト支払い／自緑創界神1コア移動→回復。Q17042）
    shinhishou: { label: "神飛翔", grant: "labelOnly", labeled: true, vfx: { caption: "バトル終了時コストか創界神コアで回復", color: "#5EB870", style: "speed" } },
    // SJ19-01。挙動は triggered（onBattleEnd・heading:"attack"）の pay 1コスト→refresh。【飛翔】【神飛翔】とは別枠
    shinHishou: { label: "真・飛翔", grant: "labelOnly", labeled: true, vfx: { caption: "バトル終了時1コストで回復", color: "#5EB870", style: "speed" } },
    // SD46-X02。挙動は triggered（onAttack）の revealOpen 2→placeGrandwalkerCores→lifeCrush→手札回収。【砲撃】としては扱わない（Q17023・Q17024）
    shinhogeki: { label: "神砲撃", grant: "labelOnly", labeled: true, vfx: { caption: "封印中オープンして創界神コア+1＆ライフ減少", color: "#E05232", style: "crush" } },
    // CB02（FC2-1a）。step（attack開始時）の pay（自身手札戻し→手札無償召喚）。Q1120〜Q1126
    shinka: { label: "進化", grant: "labelOnly", labeled: true, vfx: { caption: "手札に戻し成熟期へ進化", color: "#E07A2B", style: "awaken" } },
    // BSC30-011。【影武者】とは別枠（Q12128）。挙動は targetRedirect（to:"summoned", summonFrom:"hand", keyword:"shinKagemusha"）
    shinKagemusha: { label: "真・影武者", grant: "labelOnly", labeled: true, vfx: { caption: "手札から召喚し対象を付け替え", color: "#5A6B8A", style: "speed" } },
    // BS34-X01。挙動は triggered の pay→directAttack（maxTargets:2）＋battleWon（perBattleOpponentLeft）
    shinRenjin: { label: "真・連刃", grant: "labelOnly", vfx: { caption: "2体まで指定して同時にアタック", color: "#D9432F", style: "clash" } },
    // 【聖命】とは別枠（Q4903）
    shinseimei: { label: "神聖命", grant: "labelOnly", labeled: true, vfx: { caption: "ライフ回復", color: "#E0B642", style: "holy" } },
    // SJ19-01。挙動は triggered（onAttack）の directAttack→atBattleEnd onlyIfBlocked の lifeCrush dest:"trash" selfSymbols。【走破】とは別枠（Q18793）
    shinSouha: { label: "真・走破", grant: "labelOnly", labeled: true, vfx: { caption: "指定アタック後にシンボル数ぶんライフをトラッシュへ", color: "#E05232", style: "crush" } },
    // BS44〜。挙動は pay（cost: takeGrandwalkerCores to:"self"）。【界放】とは別枠（【界放】として扱わない）
    shoKaihou: { label: "小界放", grant: "labelOnly", labeled: true, vfx: { caption: "創界神のコアを置いて発揮", color: "#D4A64A", style: "awaken" } },
    // BS25。宣言エントリの shoraiCosts＋keywords/shorai.ts
    shorai: { label: "招雷", grant: "labelOnly", vfx: { caption: "破壊とともに召喚", color: "#2F80C7", style: "ambush" } },
    // 手札からの召喚判定はカード静的＋handKeywordGrant
    soku: { label: "神速", grant: "labelOnly", vfx: { caption: "手札から急襲召喚", color: "#2FA85A", style: "ambush" } },
    // BSC23。挙動は immunityGrant（condition selfHasSoulCore）
    soloPart: { label: "ソロパート", grant: "labelOnly", labeled: true, vfx: { caption: "ソウルコアで同名を守る", color: "#E0679A", style: "shield" } },
    // BSC35。挙動は immunityGrant（condition selfHasSoulCore・destroy/bounce。【ソロパート】とは別名）
    soloStage: { label: "ソロステージ", grant: "labelOnly", labeled: true, vfx: { caption: "ソウルコアで同名を守る", color: "#E0679A", style: "shield" } },
    // 26系。triggered（onSummon）の keyword ラベル
    soryo: { label: "操霊", grant: "labelOnly", labeled: true, vfx: { caption: "冥界の霊力操作", color: "#8A4EC2", style: "curse" } },
    // 挙動は keywords/souha.ts（directAttack→atBattleEnd onlyIfBlocked requireGrantActive の lifeCrush selfSymbols。Q16800〜Q16805）
    souha: { label: "走破", grant: "labelOnly", labeled: true, vfx: { caption: "指定アタック後にシンボル数ぶんライフ減少", color: "#E05232", style: "crush" } },
    soukaihou: { label: "創界放", grant: "labelOnly", labeled: true, vfx: { caption: "創界神のコアを置いて発揮", color: "#E6C245", style: "awaken" } },
    // BS33。挙動は pay moveSoulCore to:"removed"＋keywords/soulDrive.ts（ownKeywordActivated）
    soulDrive: { label: "ソウルドライブ", grant: "labelOnly", labeled: true, vfx: { caption: "ソウルコアを除外して発揮", color: "#E6A635", style: "soul" } },
    // Q16765：通常コア不可／Q16766：【神速】としては扱わない
    soulSoku: { label: "ソウル神速", grant: "labelOnly", vfx: { caption: "ソウルコアで急襲召喚", color: "#2FA85A", style: "ambush" } },
    // BS48-X01。挙動は triggered（onAttack）の revealOpen untilMatch repeatMax:3 → moveCards maintainCoreFrom → 残り破棄（Q7742〜Q7744）
    sousei: { label: "創聖", grant: "labelOnly", labeled: true, vfx: { caption: "創造が出るまでオープンし同時召喚", color: "#E05A2B", style: "radiance" } },
    // SD39-011 ほか。挙動は kourinOntoGrant（onto:"self"）＋soutenCombine（keywords/souten.ts。Q1111〜Q1118。KOURIN.md §7.3）
    souten: { label: "装填", grant: "labelOnly", labeled: true, vfx: { caption: "煌臨元から合体", color: "#5FA8D3", style: "awaken" } },
    // 印刷の【スピリットソウル】は kind:"symbolWhenSummoning" で表す（ここは付与分だけ。P16-13。読むのは cost.ts の activeSummoningSymbolEffects）
    spiritSoul: { label: "スピリットソウル", grant: "engine", vfx: { caption: "アルティメット召喚時にシンボル追加", color: "#E6A635", style: "soul" } },
    // CB14。挙動は triggered／activated＋pay（moveSoulCore self→trash）。【アピール】とは別枠
    starAppeal: { label: "スターアピール", grant: "labelOnly", labeled: true },
    // 26系。起動効果（activated）の keyword ラベル
    suiryu: { label: "水流", grant: "labelOnly", labeled: true, vfx: { caption: "蒼海効果発動", color: "#3286CC", style: "crush" } },
    // BS25。【装甲】とは別枠（KEYWORD_INCLUDES に入れない）。アルティメット効果も防ぎ、ブレイヴ効果は防がない（2026-12-04 ユーザー確認）
    superArmor: { label: "超装甲", grant: "engine", vfx: { caption: "指定色の効果無効（アルティメット込み）", color: "#EDF3F8", style: "shield" } },
    // 【覚醒】とは別枠だが「【覚醒】を持つ」参照には含まれる（2026-08-25 ユーザー確認。KEYWORD_INCLUDES）
    superAwaken: { label: "超覚醒", grant: "engine", vfx: { caption: "コア集結・回復", color: "#E6A635", style: "awaken" } },
    // BS36（Q5950）。【装甲】【重装甲】【超装甲】とは別枠。相手の指定色の全カード種別（スピリット/アルティメット/ブレイヴ/ネクサス/マジック）の効果を受けない
    superHeavyArmor: { label: "超重装甲", grant: "engine", vfx: { caption: "指定色の全効果無効", color: "#F2F7FB", style: "shield" } },
    // BS49〜。挙動は takeGrandwalkerCores（optional:true, to:"self"）＋if(lastGrandwalkerCores)。【界放】とは別枠（【界放】として扱わない）
    tenkaihou: { label: "天界放", grant: "labelOnly", labeled: true, vfx: { caption: "創界神のコアを置いて発揮", color: "#E68A35", style: "awaken" } },
    // BS47-094。挙動は fieldEvent（ownSpiritSummoned）の moveSoulCore reserve→life
    tenkuFuuin: { label: "天空封印", grant: "labelOnly", labeled: true, vfx: { caption: "リザーブのソウルコアをライフに置く", color: "#5EB870", style: "soul" } },
    // SD57-X02。【影武者】とは別枠（Q17274）。挙動は targetRedirect（to:"summoned", summonFrom:"hand", keyword:"tenmaKagemusha", orOpponentIsSelf:true）
    tenmaKagemusha: { label: "天魔・影武者", grant: "labelOnly", labeled: true, vfx: { caption: "手札から召喚し対象を変更", color: "#5A6B8A", style: "speed" } },
    // BS48〜。挙動は pay（cost: grandwalkerCores）→ action:"tenshin"（docs/design/SAGA_BRAVE.md §3。Q1170〜Q1193）
    tenshin: { label: "転神", grant: "labelOnly", labeled: true, vfx: { caption: "スピリットとしても扱う", color: "#E6A635", style: "awaken" } },
    // 転召の判定はカード静的エントリのみ
    tensho: { label: "転召", grant: "labelOnly", vfx: { caption: "魂の継承召喚", color: "#C78B36", style: "soul" } },
    tenshokaihou: { label: "天照界放", grant: "labelOnly", labeled: true, vfx: { caption: "創界神のコアを置いて発揮", color: "#E6A635", style: "awaken" } },
    // CB10-XX01。挙動は triggered（onAttack）の reduceCoresToTotal（Q13965〜Q13967）
    timeVent: { label: "タイムベント", grant: "labelOnly", labeled: true, vfx: { caption: "相手コアを4個残しボイドへ", color: "#D4AF37", style: "curse" } },
    // BSC35。挙動は triggered（onAttack）の timedEffect（symbolAdd liveCounter）＋discard（burst）
    tomodachiKara: { label: "トモダチカラ", grant: "labelOnly", labeled: true, vfx: { caption: "星麗の数でシンボル追加", color: "#E0679A", style: "radiance" } },
    // CB16（Q1409〜Q1415）。挙動は flashSummonFromHand（payment:"normal", ownCost, noOwnNonBraveSpirits:true）。メインステップでも使用可
    topGun: { label: "トップガン", grant: "labelOnly", labeled: true, vfx: { caption: "ブレイヴ以外の自スピリットなしで独自コスト召喚", color: "#2F80C7", style: "ambush" } },
    // 挙動は action:"tosshin"（keywords/tosshin.ts）。最低コスト相手スピリットへの指定アタック＋ブロッカー破壊時の連鎖ブロック（Q5954〜Q5969）
    tosshin: { label: "突進", grant: "labelOnly", labeled: true, vfx: { caption: "最低コストを指定し連鎖ブロック", color: "#2F80C7", style: "clash" } },
    // CB13（Q1362〜Q1364）。指定Lvの相手のスピリットの効果を受けない。【装甲】とは別枠（KEYWORD_INCLUDES に入れない）
    tpArmor: { label: "TP装甲", grant: "engine", vfx: { caption: "指定Lvの相手スピリット効果無効", color: "#A8C6DF", style: "shield" } },
    // SD53。挙動は triggered の pay（自身手札戻し）→ moveCards（トラッシュから指定名を無償召喚。Q1240〜Q1245）
    transam: { label: "トランザム", grant: "labelOnly", labeled: true, vfx: { caption: "手札に戻しトラッシュから無償召喚", color: "#E05232", style: "speed" } },
    // マジックは kind:"magic" timing:"triggerCounter"、スピリット／ブレイヴは kind:"triggerCounterSummon" に付与
    triggerCounter: { label: "トリガーカウンター", grant: "labelOnly", labeled: true, vfx: { caption: "ヒットに割り込む", color: "#D4A64A", style: "speed" } },
    // SD56-001_B（FTS-3・Q17234）。疲労状態のこのスピリットは重疲労させることでアタックできる
    tsuigeki: { label: "追撃", grant: "engine", vfx: { caption: "重疲労で再アタック", color: "#D94A32", style: "assault" } },
    // BS28。挙動は keywords/burst.ts
    uHand: { label: "Uハンド", grant: "labelOnly", vfx: { caption: "手札からバースト発動", color: "#E6A635", style: "awaken" } },
    // CB13・CB16（Q1404〜Q1408）。本来のコストが指定以下の相手の効果すべてを受けない。【PS装甲】【装甲】とは別枠
    vpsArmor: { label: "VPS装甲", grant: "engine", vfx: { caption: "本来のコスト以下の相手効果無効", color: "#B8D0E8", style: "shield" } },
    // BS50〜。挙動は pay（cost: takeGrandwalkerCores to:"self"）→ lifeCrush（kaihouVoid）。【天界放】とは別枠
    yamikaihou: { label: "闇界放", grant: "labelOnly", labeled: true, vfx: { caption: "創界神のコアを置いて発揮", color: "#6B4FA0", style: "awaken" } },
    // BS42-X03 ほか。挙動は globalConstraint の keyword ラベル。条件は ownCardsOnlyColor（Q6804〜Q6810）
    yamiOugiJigoku: { label: "闇奥義・地獄", grant: "labelOnly", labeled: true, vfx: { caption: "指定色カードのみで相手を封じる", color: "#4E8F56", style: "curse" } },
    // BS42-X02。挙動は triggered の keyword ラベル。条件は ownCardsOnlyColor（field+tegamoto）
    yamiOugiTengoku: { label: "闇奥義・天獄", grant: "labelOnly", labeled: true, vfx: { caption: "紫のカードのみでライフを奪う", color: "#7B4BA8", style: "curse" } },
    // マジックは kind:"magic" timing:"zeroCounter" に付与（logic/zeroCounter.ts）
    zennoukaihou: { label: "全能界放", grant: "labelOnly", labeled: true, vfx: { caption: "全能の創界神のコアを置いて発揮", color: "#E6C245", style: "awaken" } },
    zeroCounter: { label: "ゼロカウンター", grant: "labelOnly", labeled: true, vfx: { caption: "無償召喚に割り込む", color: "#7A9CC6", style: "speed" } },
    // BS52-X03（F5253-22・Q8263）。挙動は flashSummonFromHand（payment:"normalWithSoulCore"）。【音速】としては扱わない
    zettaiOnsoku: { label: "絶対音速", grant: "labelOnly", labeled: true, vfx: { caption: "ソウルコアを含めてフラッシュ召喚", color: "#3FA7A0", style: "speed" } },
    // CB14。挙動は triggered／activated＋pay（moveSoulCore self→trash）。【アピール】とは別枠（Q14258）
    zodiacAppeal: { label: "星座アピール", grant: "labelOnly", labeled: true },
    // 26系。起動効果（activated）の keyword ラベル
    zofuku: { label: "増幅", grant: "labelOnly", labeled: true, vfx: { caption: "効果増幅", color: "#D95A38", style: "awaken" } },
    // 挙動は triggered（onSummon）の sequence（revealOpen 2→moveCards summonedBy:"zoushoku"。#1557）
    zoushoku: { label: "増食", grant: "labelOnly", labeled: true, vfx: { caption: "オープンして召喚", color: "#7FB069", style: "speed" } },
} as const satisfies Record<string, KeywordEntry>

export type Keyword = keyof typeof KEYWORD_REGISTRY

// kind:"keywordGrant" で付与できるキーワード（KEYWORD_REGISTRY の grant が engine / paired のもの。labelOnly を除外。#1274）
export type GrantableKeyword = {
    [K in Keyword]: (typeof KEYWORD_REGISTRY)[K]["grant"] extends "labelOnly" ? never : K
}[Keyword]
