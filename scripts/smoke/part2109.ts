// smoke パート2109（CB06 u06：CB06-067 / CB06-069 / CB06-XX01 / CB06-X06 / CB06-076）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { instanceSymbolCount, instanceSymbolMarks } from "../../shared/rules/symbols"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const ULTI = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット）
const CROSS_Z = "CB06-067" // 仮面ライダークローズマグマ（6色・スピリット・コスト8）
const BUILD = "CB06-014" // 仮面ライダービルド ラビットタンクフォーム ［3］（赤/青・コスト4）
const CROSS_BUILD = "CB06-015" // 仮面ライダービルド クローズビルドフォーム（赤/青・コスト9）
const GREASE = "CB06-068" // 仮面ライダーグリスブリザード（6色・コスト8）
const KIVAT = "CB06-069" // キバットバットIII世（紫・ブレイヴ・コスト3）
const KIVA_CH = "CB06-020" // 仮面ライダーキバ バッシャーフォーム（紫・コスト4・【チェンジ】コスト6以下仮面）
const FAIZ_CH = "CB06-003" // 仮面ライダーファイズ ［2］（赤・【チェンジ】）
const DAN_GOD = "CB06-XX01" // 檀黎斗神（6色・創界神ネクサス・コスト2）
const GAMER1 = "CB06-046" // 仮面ライダーエグゼイド アクションゲーマー レベル1（白・仮面）
const GAMER2 = "CB06-048" // 仮面ライダースナイプ シューティングゲーマー レベル2（白・仮面）
const GAMER3 = "CB06-049" // 仮面ライダーブレイブ クエストゲーマー レベル2（白・仮面）
const GAMER4 = "CB06-050" // 仮面ライダーレーザー バイクゲーマー レベル2（白・仮面）
const GENIUS = "CB06-X06" // 仮面ライダービルド ジーニアスフォーム（6色・コスト9・煌臨）
const BUILD_MAGIC = "BS03-141" // ビルドアップ（青・マジック・カード名に「ビルド」を含む）
const RED_ARMOR = "BS02-040" // 【装甲：赤】持ち白スピリット（Q13428検証用）
const CRIMSON = "CB06-076" // クリムゾンスマッシュ（赤・マジック・コスト6）
const FLAME_DANCE = "BS01-121" // フレイムダンス（赤・フラッシュBP破壊マジック）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(ULTI).type === "ultimate", "ULTIはアルティメット")
    assert(getCard(CROSS_Z).name === "仮面ライダークローズマグマ" && getCard(CROSS_Z).cost === 8, "CB06-067確認")
    assert(getCard(BUILD).name.includes("ビルド"), "BUILDにビルドを含む")
    assert(getCard(CROSS_BUILD).name.includes("クローズ") && getCard(CROSS_BUILD).cost >= 6, "CROSS_BUILD確認")
    assert(getCard(GREASE).name.includes("グリス"), "GREASEにグリスを含む")
    assert(getCard(KIVAT).name === "キバットバットIII世" && getCard(KIVAT).type === "brave", "CB06-069確認")
    assert(getCard(KIVA_CH).name.includes("キバ") && getCard(KIVA_CH).cost === 4, "KIVA_CH確認")
    assert(getCard(FAIZ_CH).name.includes("ファイズ"), "FAIZ_CH確認")
    assert(getCard(DAN_GOD).name === "檀黎斗神" && getCard(DAN_GOD).type === "nexus", "CB06-XX01確認")
    assert(getCard(GAMER1).name.includes("ゲーマー") && getCard(GAMER2).name.includes("ゲーマー"), "GAMER1/2確認")
    assert(getCard(GAMER3).name.includes("ゲーマー") && getCard(GAMER4).name.includes("ゲーマー"), "GAMER3/4確認")
    assert(getCard(GENIUS).name === "仮面ライダービルド ジーニアスフォーム" && getCard(GENIUS).cost === 9, "CB06-X06確認")
    assert(getCard(BUILD_MAGIC).type === "magic" && getCard(BUILD_MAGIC).name.includes("ビルド"), "BUILD_MAGIC確認")
    assert(getCard(RED_ARMOR).effect.includes("【装甲：赤】"), "RED_ARMOR確認")
    assert(getCard(CRIMSON).name === "クリムゾンスマッシュ" && getCard(CRIMSON).type === "magic" && getCard(CRIMSON).cost === 6, "CB06-076確認")
    assert(getCard(FLAME_DANCE).name === "フレイムダンス" && getCard(FLAME_DANCE).type === "magic", "FLAME_DANCE確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    const card = getCard(cardId)
    if (card.type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (card.type === "nexus" && card.nexusKind === "grandwalker") s.players[pid].field.grandwalkers.push(inst)
    else if (card.type === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. CB06-067 仮面ライダークローズマグマ ===")
{
    // 1a. 自分のアタックステップのフラッシュでコスト6以上の自スピリットに《煌臨》できる
    const s = game("067-kourin")
    const host = put(s, "p1", CROSS_BUILD, 2)
    s.players.p1.hand.push(CROSS_Z)
    const handIdx = s.players.p1.hand.indexOf(CROSS_Z)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: host.instanceId })
    handleAction(s, "p2", { type: "pass" })
    const err = handleAction(s, "p1", { type: "kourin", handIndex: handIdx, targetInstanceId: host.instanceId })
    assert(err === null, `067-e1: kourin成功（err=${err}）`)
    assert(host.cardId === CROSS_Z, "067-e1: コスト6以上の自スピリットに煌臨できる")
    assert((host.kourinOrigins ?? []).includes(CROSS_BUILD), "067-e1: 元のスピリットが煌臨元になる")
}
{
    // 1b. e2（BP+10000＋両陣営すべての場のビルド/クローズ/グリス煌臨元1枚につき+10000：Q13404）と e3（Lv2バトル終了時ライフ1個トラッシュ）
    const s = game("067-attack-lv2")
    const me = put(s, "p1", CROSS_Z, 3) // Lv2: 素BP 12000
    me.kourinOrigins = [BUILD, VANILLA] // 対象1枚（BUILD）＋非対象1枚（VANILLA）
    const ally = put(s, "p1", VANILLA, 1)
    ally.kourinOrigins = [CROSS_BUILD] // 他の自スピリットの下に1枚
    const oppSp = put(s, "p2", VANILLA, 1)
    oppSp.kourinOrigins = [GREASE] // 相手スピリットの下に1枚
    const oppUlt = put(s, "p2", ULTI, 1)
    oppUlt.kourinOrigins = [BUILD] // 相手アルティメットの下に1枚
    // 合計4枚 → +10000 + 4*10000 = +50000 → 12000 + 50000 = 62000
    const lifeBefore = s.players.p2.life
    const trashBefore = s.players.p2.trashCores
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(effectiveBp(s, "p1", me) === 62000, `067-e2: 両陣営4枚分でBP62000（実測=${effectiveBp(s, "p1", me)}）`)
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    // 2シンボルでライフ2個リザーブ＋バトル終了時e3でライフ1個トラッシュ
    assert(s.players.p2.life === lifeBefore - 3, `067-e3: Lv2アタックのバトル終了時にライフ合計-3（実測=${s.players.p2.life}）`)
    assert(s.players.p2.trashCores === trashBefore + 1, `067-e3: バトル終了時の1個はトラッシュへ（実測=${s.players.p2.trashCores}）`)
}
{
    // 1c. Lv1では e2（煌臨元0枚で+10000のみ）は働くが、e3（Lv2）は働かない
    const s = game("067-attack-lv1")
    const me = put(s, "p1", CROSS_Z, 1) // Lv1: 素BP 9000
    const lifeBefore = s.players.p2.life
    const trashBefore = s.players.p2.trashCores
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(effectiveBp(s, "p1", me) === 19000, `067-e2: 煌臨元0枚でBP19000（実測=${effectiveBp(s, "p1", me)}）`)
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    assert(s.players.p2.life === lifeBefore - 2, `067-e3: Lv1ではバトル終了時ライフ破棄は起きない（実測=${s.players.p2.life}）`)
    assert(s.players.p2.trashCores === trashBefore, `067-e3: Lv1ではトラッシュ増えず（実測=${s.players.p2.trashCores}）`)
}

console.log("=== 2. CB06-069 キバットバットIII世 ===")
{
    // 2a. e1: 召喚時に上から3枚オープンし、「キバ」1枚を手札に加え残りを破棄
    const s = game("069-e1")
    s.players.p1.hand = [KIVAT]
    s.players.p1.deck = [VANILLA, KIVA_CH, VANILLA, ...s.players.p1.deck]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `069-e1: 召喚成功（err=${err}）`)
    assert(s.players.p1.hand.includes(KIVA_CH), "069-e1: 「キバ」を手札に加えた")
    assert(s.players.p1.trashCards.filter((id) => id === VANILLA).length === 2, "069-e1: 残り2枚は破棄された")
}
{
    // 2b. e2（対話あり・合体する）: スピリット状態のCB06-069をキバの【チェンジ】で入れ替え、合体を選ぶと手札に戻らず合体し、召喚時効果は発揮しない（Q20999・Q21001）
    const s = game("069-e2-combine", true)
    const kivat = put(s, "p1", KIVAT, 1)
    s.players.p1.hand = [KIVA_CH]
    const deckBefore = s.players.p1.deck.length
    const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB06-020-e1" })
    assert(err === null, `069-e2: キバのチェンジ使用成功（err=${err}）`)
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.candidates.includes(kivat.instanceId), "069-e2: スピリット状態のCB06-069が入れ替え候補に出る（Q20999）")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: kivat.instanceId }) === null, "069-e2: 入れ替え対象にCB06-069を選ぶ")
    assert(s.pendingChoice?.kind === "option" && Boolean(s.pendingChoice.options?.includes("合体する")), "069-e2: 合体するかの選択が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "合体する" }) === null, "069-e2: 合体するを選ぶ")
    assert(s.pendingChoice === null, "069-e2: 選択完了")
    assert(kivat.cardId === KIVA_CH, "069-e2: 入れ替わってキバになった")
    assert((kivat.braveRefs?.length ?? 0) === 1 && s.players.p1.field.combinedBraves.some((b) => b.cardId === KIVAT), "069-e2: 手札に戻らず入れ替えたスピリットに合体した")
    assert(!s.players.p1.hand.includes(KIVAT), "069-e2: 手札に戻っていない")
    assert(s.players.p1.deck.length === deckBefore, "069-e2: 合体しても召喚時効果は発揮しない（Q21001）")
}
{
    // 2c. e2（対話あり・手札に戻す）: 合体しない場合は手札に戻る（Q21000）
    const s = game("069-e2-hand", true)
    const kivat = put(s, "p1", KIVAT, 1)
    s.players.p1.hand = [KIVA_CH]
    handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB06-020-e1" })
    handleAction(s, "p1", { type: "resolveChoice", instanceId: kivat.instanceId })
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "069-e2: 手札に戻すを選ぶ")
    assert(kivat.cardId === KIVA_CH && (kivat.braveRefs?.length ?? 0) === 0, "069-e2: 合体していない")
    assert(s.players.p1.hand.includes(KIVAT), "069-e2: 合体しない場合は手札に戻る（Q21000）")
}
{
    // 2d. e2（不成立）: 「キバ」を含まないカードの【チェンジ】では入れ替えられない
    const s = game("069-e2-non-kiva", true)
    const kivat = put(s, "p1", KIVAT, 1)
    s.players.p1.hand = [FAIZ_CH]
    handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB06-003-e2" })
    assert(s.pendingChoice === null && kivat.cardId === KIVAT, "069-e2: ファイズのチェンジではCB06-069と入れ替えられない")
}
{
    // 2e. e3: 【合体中】自分の【チェンジ】で入れ替えるとき、このブレイヴをコスト0にする
    const s = game("069-e3", true)
    const host = put(s, "p1", KIVA_CH, 1) // コスト4 + ブレイヴ3 = 合計7だが、e3でコスト4扱い→コスト6以下チェンジ可
    const brave = createInstance(KIVAT, s.turn, 0)
    s.players.p1.field.combinedBraves.push(brave)
    host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    s.players.p1.hand = [KIVA_CH]
    handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB06-020-e1" })
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.candidates.includes(host.instanceId), "069-e3: 合体中のコスト3を0として扱いコスト6以下チェンジ対象になる")
}

console.log("=== 3. CB06-XX01 檀黎斗神 ===")
{
    // 3a. e1（FCB06-23）: 自分の【チェンジ】の効果発揮後にボイドからコア1個を置く（《神託》ではない：Q23778）
    const s = game("xx01-e1", true)
    const gw = put(s, "p1", DAN_GOD, 0)
    const sp = put(s, "p1", KIVA_CH, 1)
    s.players.p1.hand = [KIVA_CH]
    handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB06-020-e1" })
    assert(gw.cores === 0, "XX01-e1: チェンジ解決途中（入れ替え選択前）ではまだコアは置かれない")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: sp.instanceId }) === null, "XX01-e1: 入れ替えを選ぶ")
    assert(gw.cores === 1, `XX01-e1: チェンジ解決終了後にボイドからコア1個置かれる（実測=${gw.cores}）`)
}
{
    // 「自分の【チェンジ】」なので、相手の檀黎斗神には置かれない（同じ出来事が両者に届く）
    const s = game("xx01-e1-opp", true)
    const gw = put(s, "p2", DAN_GOD, 0)
    const sp = put(s, "p1", KIVA_CH, 1)
    s.players.p1.hand = [KIVA_CH]
    handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB06-020-e1" })
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: sp.instanceId }) === null, "XX01-e1: 相手が入れ替えを選ぶ")
    assert(sp.cardId === KIVA_CH && gw.cores === 0, `XX01-e1: 相手の【チェンジ】ではコアは置かれない（実測=${gw.cores}）`)
}
{
    // 3b. e2（FCB06-24）: 【神技：5】4枚オープンし、1枚ずつ「召喚する／手札に加える／破棄する」を選べる（Q23779）。《神託》は発揮されない
    const s = game("xx01-e2", true)
    const gw = put(s, "p1", DAN_GOD, 5)
    s.players.p1.deck = [GAMER1, GAMER2, GAMER3, GAMER4, ...s.players.p1.deck]
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "CB06-XX01-e2" })
    assert(err === null, `XX01-e2: 神技5起動成功（err=${err}）`)
    assert(gw.cores === 0, "XX01-e2: コア5個をボイドに置いた")
    // 4枚に対して 2枚召喚・1枚手札・1枚破棄 を選ぶ（Q23779）
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.options?.length === 3, "XX01-e2: 1枚目に3択が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "召喚する" }) === null, "XX01-e2: 1枚目を召喚する")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "召喚する" }) === null, "XX01-e2: 2枚目を召喚する")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "手札に加える" }) === null, "XX01-e2: 3枚目を手札に加える")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "破棄する" }) === null, "XX01-e2: 4枚目を破棄する")
    // 召喚時の置くコア選択（対話あり）が来たらリザーブから1個置いて進める
    let guard = 0
    while (s.pendingChoice !== null && guard++ < 10) {
        if (s.pendingChoice.kind === "option" && s.pendingChoice.options?.[0]) {
            handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options[0] })
        } else {
            handleAction(s, "p1", { type: "resolveChoice" })
        }
    }
    assert(s.players.p1.field.spirits.some((x) => x.cardId === GAMER1), "XX01-e2: GAMER1が召喚された")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === GAMER2), "XX01-e2: GAMER2が召喚された")
    assert(s.players.p1.hand.includes(GAMER3), "XX01-e2: GAMER3が手札に加わった")
    assert(s.players.p1.trashCards.includes(GAMER4), "XX01-e2: GAMER4が破棄された")
    assert(gw.cores === 0, `XX01-e2: この効果で《神託》は発揮されない（実測=${gw.cores}）`)
}
{
    // 3c. e3（FCB06-25）: 【神域】Lv2で自分のスピリットすべてに神シンボル1つを追加する（Lv1では追加しない）
    const s = game("xx01-e3")
    const gw = put(s, "p1", DAN_GOD, 9) // Lv1（Lv2は10コア）
    const sp = put(s, "p1", VANILLA, 1) // 素シンボル：赤1
    assert(!instanceSymbolMarks(sp).includes("god"), "XX01-e3: Lv1では神シンボルは追加されない")
    assert(instanceSymbolCount(sp) === 1, "XX01-e3: Lv1ではシンボル数1")
    gw.cores = 10
    refreshLevelAsOverrides(s)
    assert(instanceSymbolMarks(sp).includes("god"), "XX01-e3: Lv2で自分のスピリットに神シンボルが追加される")
    assert(instanceSymbolCount(sp) === 2, `XX01-e3: Lv2でシンボル数2（実測=${instanceSymbolCount(sp)}）`)
}

console.log("=== 4. CB06-X06 仮面ライダービルド ジーニアスフォーム ===")
{
    // 4a. e1（煌臨：コスト6以上・お互いのアタックステップ）+ e2a（煌臨時：手札/トラッシュから「ビルド」を煌臨元に追加→回復。マジックも可：Q13423）
    const s = game("x06-e1-e2a")
    const base = put(s, "p1", CROSS_BUILD, 2)
    base.isRested = true
    const oppAtk = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [GENIUS, BUILD_MAGIC]
    s.turnPlayer = "p2" // 相手のアタックステップでも煌臨できる
    s.phase = "attack"
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "X06-e1: 相手アタック宣言でフラッシュへ")
    const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })
    assert(err === null, `X06-e1: 相手アタックステップにコスト6以上へ煌臨成功（err=${err}）`)
    assert(base.cardId === GENIUS, "X06-e1: ジーニアスフォームに煌臨した")
    assert(Boolean(base.kourinOrigins?.includes(BUILD_MAGIC)), "X06-e2a: 手札のマジック（ビルドアップ）を煌臨元カードに追加できた（Q13423）")
    assert(!base.isRested, "X06-e2a: 追加したのでこのスピリットは回復した")
}
{
    // 4b. e2b（アタック時）：トラッシュの「ビルド」を煌臨元に追加して回復
    const s = game("x06-e2b")
    const sp = put(s, "p1", GENIUS, 2)
    s.players.p1.trashCards = [BUILD]
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "X06-e2b: アタック宣言")
    assert(Boolean(sp.kourinOrigins?.includes(BUILD)), "X06-e2b: トラッシュのビルドを煌臨元に追加した")
    assert(!sp.isRested, "X06-e2b: 追加したのでアタック中に回復した")
}
{
    // 4c. e3（FCB06-22）：Lv2フラッシュで【チェンジ】持ち煌臨元をデッキの下に戻し、入れ替えず効果発揮（Q13424/Q13428/Q13430）＋檀黎斗神の e1 誘発
    const s = game("x06-e3")
    const gw = put(s, "p1", DAN_GOD, 0)
    const sp = put(s, "p1", GENIUS, 2) // Lv2
    const atk = put(s, "p1", VANILLA, 1)
    sp.kourinOrigins = [KIVA_CH] // 紫単色・相手のスピリット1体のコア2個をリザーブへ
    const oppSp = put(s, "p2", RED_ARMOR, 3) // 【装甲：赤】持ち。X06は6色だが発揮主体は紫のKIVA_CHなので通る（Q13428）
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "X06-e3: アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "X06-e3: 相手フラッシュパス→自分のフラッシュ優先権")
    const deckLenBefore = s.players.p1.deck.length
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: sp.instanceId, effectId: "CB06-X06-e3" })
    assert(err === null, `X06-e3: 煌臨元チェンジ発揮成功（err=${err}）`)
    assert((sp.kourinOrigins?.length ?? 0) === 0, "X06-e3: 煌臨元から抜けた")
    assert(s.players.p1.deck.length === deckLenBefore + 1 && s.players.p1.deck[s.players.p1.deck.length - 1] === KIVA_CH, "X06-e3: 煌臨元カードはデッキの一番下に戻り移動しない（Q13424）")
    assert(sp.cardId === GENIUS && !s.players.p1.field.spirits.some((x) => x.cardId === KIVA_CH), "X06-e3: 入れ替えは行わない（Q13424）")
    assert(!s.players.p1.trashCards.includes(KIVA_CH), "X06-e3: トラッシュへ破棄もされない")
    assert(oppSp.cores === 1, `X06-e3: 紫単色のKIVA_CHの効果として発揮されるため【装甲：赤】を貫通してコア2個除去（実測=${oppSp.cores}、Q13428）`)
    assert(gw.cores === 1, `X06-e3: 自分の【チェンジ】発揮後なので檀黎斗神にコア+1（実測=${gw.cores}）`)
}
{
    // 4d. e3（対話あり・複数煌臨元選択 & Lv1不成立）
    const s = game("x06-e3-choice", true)
    const sp = put(s, "p1", GENIUS, 1) // Lv1
    const atk = put(s, "p1", VANILLA, 1)
    sp.kourinOrigins = [KIVA_CH, FAIZ_CH]
    const oppSp = put(s, "p2", VANILLA, 3)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "X06-e3: アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "X06-e3: 相手フラッシュパス")
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: sp.instanceId, effectId: "CB06-X06-e3" }) !== null, "X06-e3: Lv1では起動できない")
    sp.cores = 2 // Lv2
    refreshLevelAsOverrides(s)
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: sp.instanceId, effectId: "CB06-X06-e3" }) === null, "X06-e3: Lv2で起動")
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.options?.length === 2, "X06-e3: 【チェンジ】持ち煌臨元2枚から選ぶ選択が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "X06-e3: KIVA_CHを選ぶ")
    assert(s.pendingChoice === null, "X06-e3: 入れ替え選択は出ず解決完了")
    assert(oppSp.cores === 1, `X06-e3: 選んだKIVA_CHの効果でコア2個除去（実測=${oppSp.cores}）`)
    assert(s.players.p1.deck[s.players.p1.deck.length - 1] === KIVA_CH, "X06-e3: 選んだKIVA_CHがデッキの下に戻った")
}

console.log("=== 5. CB06-076 クリムゾンスマッシュ ===")
{
    // 5a. e1: 「ファイズ」がアタックしている間コスト3＋軽減シンボルでさらに軽減可（Q26270）
    const s = game("076-e1-cost")
    const faiz = put(s, "p1", FAIZ_CH, 1) // 赤シンボル1
    put(s, "p1", VANILLA, 1) // 赤シンボル1（計赤2→コスト3-2=1）
    const opp = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [CRIMSON]
    s.players.p1.reserve = 1 // 1コアしかないのでコスト1で払えることの証明になる
    s.players.p1.soulCore = { zone: "trash" }
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: faiz.instanceId }) === null, "076-e1: ファイズでアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "076-e1: 相手フラッシュパス")
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, `076-e1: ファイズアタック中にコスト3→赤2軽減の1コストで使用できた（err=${err}）`)
    assert(s.players.p1.reserve === 0, "076-e1: 1コスト支払われた")
    assert(s.timedEffects.some((r) => r.target.kind === "instance" && r.target.instanceId === opp.instanceId), "076-e1: 相手スピリットに効果が掛かった")
}
{
    // 5b. e2（ブロック前指定・BP比べ破壊）：指定したスピリットに強制ブロックさせ、BP比べ破壊で相手ライフ2個をトラッシュへ
    const s = game("076-e2-bp", true)
    const atk = put(s, "p1", GENIUS, 2) // BP12000
    const oppTarget = put(s, "p2", VANILLA, 1) // BP1000（指定先）
    const oppOther = put(s, "p2", VANILLA, 1) // 別のスピリット
    s.players.p1.hand = [CRIMSON]
    s.phase = "attack"
    const lifeBefore = s.players.p2.life
    const trashBefore = s.players.p2.trashCores
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "076-e2-bp: クリムゾンスマッシュ使用")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: oppTarget.instanceId }) === null, "076-e2-bp: oppTargetを指定")
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    assert(handleAction(s, "p2", { type: "takeLife" }) !== null, "076-e2-bp: 強制ブロックのためライフで受けられない")
    assert(handleAction(s, "p2", { type: "block", instanceId: oppOther.instanceId }) !== null, "076-e2-bp: 指定外のスピリットではブロックできない")
    assert(handleAction(s, "p2", { type: "block", instanceId: oppTarget.instanceId }) === null, "076-e2-bp: 指定したスピリットでブロック")
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    assert(s.players.p2.life === lifeBefore - 2, `076-e2-bp: BP比べ破壊で相手ライフ-2（実測=${s.players.p2.life}）`)
    assert(s.players.p2.trashCores === trashBefore + 2, `076-e2-bp: 2個は相手のトラッシュへ（実測=${s.players.p2.trashCores}）`)
}
{
    // 5c. e2（ブロック後指定・効果破壊・2回使用で4個：Q26274/Q26275）
    const s = game("076-e2-double-effect")
    s.players.p1.reserve = 20
    const atk = put(s, "p1", VANILLA, 1)
    const oppBlocker = put(s, "p2", VANILLA, 1) // BP1000
    s.players.p1.hand = [CRIMSON, CRIMSON, FLAME_DANCE]
    s.phase = "attack"
    const lifeBefore = s.players.p2.life
    const trashBefore = s.players.p2.trashCores
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    assert(handleAction(s, "p2", { type: "block", instanceId: oppBlocker.instanceId }) === null, "076-e2-2x: 相手ブロック")
    handleAction(s, "p2", { type: "pass" })
    // ブロック後のフラッシュでクリムゾンスマッシュを2回使用し、フレイムダンスで効果破壊
    const err1 = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err1 === null, `076-e2-2x: 1回目使用（Q26274、err=${err1}）`)
    handleAction(s, "p2", { type: "pass" })
    const err2 = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err2 === null, `076-e2-2x: 2回目使用（Q26275、err=${err2}）`)
    handleAction(s, "p2", { type: "pass" })
    const err3 = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err3 === null, `076-e2-2x: フレイムダンスで効果破壊（err=${err3}）`)
    assert(s.players.p2.life === lifeBefore - 4, `076-e2-2x: 2回使用＋効果破壊で相手ライフ-4（実測=${s.players.p2.life}、Q26275）`)
    assert(s.players.p2.trashCores === trashBefore + 4, `076-e2-2x: 4個すべて相手のトラッシュへ（実測=${s.players.p2.trashCores}）`)
}
{
    // 5d. e2（消滅では働かない）：ブロック後にクリムゾンスマッシュ→コア除去で消滅させてもライフは減らない
    const s = game("076-e2-vanish")
    s.players.p1.reserve = 20
    const atk = put(s, "p1", VANILLA, 1)
    const oppBlocker = put(s, "p2", VANILLA, 1) // 1コア→KIVA_CHで2個除去すると消滅
    s.players.p1.hand = [CRIMSON, KIVA_CH]
    s.phase = "attack"
    const lifeBefore = s.players.p2.life
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "block", instanceId: oppBlocker.instanceId })
    handleAction(s, "p2", { type: "pass" })
    const err1 = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err1 === null, `076-e2-vanish: クリムゾンスマッシュ使用（err=${err1}）`)
    handleAction(s, "p2", { type: "pass" })
    const err2 = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB06-020-e1" })
    assert(err2 === null, `076-e2-vanish: KIVA_CHでコア除去して消滅（err=${err2}）`)
    assert(s.players.p2.field.spirits.length === 0, "076-e2-vanish: ブロッカーは消滅した")
    assert(s.players.p2.life === lifeBefore, `076-e2-vanish: 消滅ではライフは減らない（実測=${s.players.p2.life}）`)
}
{
    // 5e. e2（メインステップ使用は解決終了時に無効：Q26294）
    const s = game("076-e2-main")
    const atk = put(s, "p1", GENIUS, 2)
    const opp = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [CRIMSON]
    const lifeBefore = s.players.p2.life
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "076-e2-main: メインステップで使用")
    handleAction(s, "p1", { type: "nextPhase" }) // アタックステップへ
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    // 強制ブロックが切れているので、ブロックしても破壊時ライフ減は起きない（かつライフ受けも可）
    assert(handleAction(s, "p2", { type: "block", instanceId: opp.instanceId }) === null, "076-e2-main: ブロック")
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    assert(s.players.p2.life === lifeBefore, `076-e2-main: メインステップ使用分は無効なので破壊されてもライフ減らず（実測=${s.players.p2.life}、Q26294）`)
}
{
    // 5f. e2（アルティメット対象）：アルティメットにも強制ブロック＋ブロック中破壊時ライフ2個トラッシュが働く
    const s = game("076-e2-ulti")
    const atk = put(s, "p1", GENIUS, 3) // BP16000（アルティメットより高BP）
    const oppUlt = put(s, "p2", ULTI, 1)
    s.players.p1.hand = [CRIMSON]
    s.phase = "attack"
    const lifeBefore = s.players.p2.life
    const trashBefore = s.players.p2.trashCores
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "076-e2-ulti: アルティメットにクリムゾンスマッシュ")
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    assert(handleAction(s, "p2", { type: "takeLife" }) !== null, "076-e2-ulti: アルティメットに強制ブロックが掛かっている")
    assert(handleAction(s, "p2", { type: "block", instanceId: oppUlt.instanceId }) === null, "076-e2-ulti: アルティメットでブロック")
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    assert(s.players.p2.life === lifeBefore - 2, `076-e2-ulti: アルティメットがBP比べ破壊され相手ライフ-2（実測=${s.players.p2.life}）`)
    assert(s.players.p2.trashCores === trashBefore + 2, `076-e2-ulti: 2個トラッシュへ（実測=${s.players.p2.trashCores}）`)
}

console.log("すべてのチェックに合格しました 🎉（part2109）")
