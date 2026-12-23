// smoke パート1833（BSC29P u01：BSC29-001〜003・LM16-01〜03・BSC29-004・006・015・017＋triggered.condition.selfSummonedFrom）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    endTurn,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
    spiritHasKeyword,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const ACCEL_CARDS = ["BSC29-001", "BSC29-002", "BSC29-003", "LM16-01", "LM16-02", "LM16-03"] as const
const DINNER = "BSC29-004" // 茂上家の晩餐
const KOKETSU = "BSC29-006" // コケツにいらずんばコージを得ず
const CRIMSON = "BSC29-015" // クリムゾンストライク
const RISING = "BSC29-017" // ライジングサン

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000/3000）
const NEXUS = "BS01-099" // 百識の谷（ネクサス）
const IMAJIN = "BS35-067" // 武龍魔神（異魔神ブレイヴ・コスト5）
const SUMMON_BURST = "BS14-010" // 皇牙獣キンタローグ・ベアー（相手の『召喚時』発揮後バースト）
const CRAB1 = "BS10-X03" // 巨蟹武神キャンサード（「蟹」）
const CRAB2 = "BS15-029" // ズガニ（「ガニ」）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（Lv3:6000 / Lv4:10000）
const WURM = "BS09-X35" // 超神星龍ジークヴルム・ノヴァ（「ヴルム」）
const APOLLO = "X005R" // 北斗七星龍ジーク・アポロドラゴン（「アポロ」）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard("BSC29-001").name === "丁未機グロリアス・ラクーン", "BSC29-001")
    assert(getCard("BSC29-002").name === "庚申師オンコット・マーリン", "BSC29-002")
    assert(getCard("BSC29-003").name === "癸亥坊カラミティ・ウリ", "BSC29-003")
    assert(getCard("LM16-01").name === "甲寅獣リボル・コレオン", "LM16-01")
    assert(getCard("LM16-02").name === "壬辰竜ウロヴォドラ", "LM16-02")
    assert(getCard("LM16-03").name === "辛酉鳥ゲイル・チキンナイト", "LM16-03")
    assert(getCard(DINNER).name === "茂上家の晩餐" && getCard(DINNER).type === "nexus", "BSC29-004")
    assert(getCard(KOKETSU).name === "コケツにいらずんばコージを得ず" && getCard(KOKETSU).type === "nexus", "BSC29-006")
    assert(getCard(CRIMSON).name === "クリムゾンストライク" && getCard(CRIMSON).type === "magic", "BSC29-015")
    assert(getCard(RISING).name === "ライジングサン" && getCard(RISING).type === "magic", "BSC29-017")
    assert(getCard(IMAJIN).family.includes("異魔神") && getCard(IMAJIN).type === "brave", "BS35-067は異魔神ブレイヴ")
    assert(getCard(SUMMON_BURST).name === "皇牙獣キンタローグ・ベアー", "BS14-010は召喚時発揮後バースト")
    assert(getCard(CRAB1).name.includes("蟹") && getCard(CRAB2).name.includes("ガニ"), "蟹・ガニのカード確認")
    assert(getCard(ULT).type === "ultimate", "BS24-058はアルティメット")
    assert(getCard(WURM).name.includes("ヴルム") && getCard(APOLLO).name.includes("アポロ"), "ヴルム・アポロのカード確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUlt(s: GameState, pid: PlayerId, cardId: string, cores = 3): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. selfSummonedFrom（対話あり）：手元から召喚で発動／手札から召喚で不発＆相手召喚時バースト不発（Q12098） ===")
{
    // 1a. 手元から召喚（対話あり）：発動確認が出て受けると手札の異魔神ブレイヴを無償召喚できる
    const s = game("tegamoto-interactive", true)
    s.players.p1.tegamoto = ["BSC29-001"]
    s.players.p1.hand = [IMAJIN]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, fromTegamoto: true, cores: 1 })
    assert(err === null, `手元から召喚が通る: ${err}`)
    assert(s.pendingChoice !== null, "手元から召喚すると召喚時効果の確認待ちになる")
    for (let i = 0; i < 8 && s.pendingChoice !== null; i++) {
        const ch = s.pendingChoice
        if (ch.kind === "option") {
            const opt = ch.options?.[0]
            assert(opt !== undefined && handleAction(s, ch.pid, { type: "resolveChoice", option: opt }) === null, `option選択: ${opt}`)
        } else if (ch.kind === "card") {
            const idx = ch.cardIndices?.[0] ?? 0
            assert(handleAction(s, ch.pid, { type: "resolveChoice", cardIndex: idx }) === null, `card選択: ${idx}`)
        } else if (ch.kind === "target") {
            const id = ch.candidates[0]
            assert(handleAction(s, ch.pid, { type: "resolveChoice", ...(id ? { instanceId: id } : {}) }) === null, "target選択")
        } else {
            break
        }
    }
    assert(s.pendingChoice === null, "選択がすべて完了している")
    assert(
        s.players.p1.field.spirits.some((sp) => sp.cardId === IMAJIN) ||
            s.players.p1.field.combinedBraves.some((b) => b.cardId === IMAJIN),
        "手札の異魔神ブレイヴが無償召喚された",
    )

    // 1b. 手札から召喚（対話あり・Q12098）：確認が出ず、相手の召喚時発揮後バーストも発動しない
    const s2 = game("hand-no-burst", true)
    s2.players.p1.hand = ["BSC29-001", IMAJIN]
    placeBurst(s2, "p2", SUMMON_BURST)
    const err2 = handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(err2 === null, `手札から召喚が通る: ${err2}`)
    assert(s2.pendingChoice === null, "手札から召喚すると召喚時効果の確認も相手バーストの確認も出ない（Q12098）")
    assert(s2.players.p2.burst === SUMMON_BURST, "相手の召喚時発揮後バーストはセットされたまま発動していない")
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === "BSC29-001"), "BSC29-001自体は場に出ている")
    assert(!s2.players.p1.field.spirits.some((sp) => sp.cardId === IMAJIN), "異魔神ブレイヴは召喚されていない")
}

console.log("=== 2. アクセル6枚（BSC29-001〜003・LM16-01〜03）の全12エントリ発火＋オープン拒否でも手元へ ===")
{
    for (const cid of ACCEL_CARDS) {
        const s = game(`accel-${cid}`)
        s.players.p1.hand = [cid]
        // 山札上3枚：異魔神ブレイヴ・十冠スピリット（LM16-01）・バニラ
        s.players.p1.deck = [IMAJIN, "LM16-01", VANILLA, VANILLA, VANILLA]
        const err1 = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: `${cid}-e1` })
        assert(err1 === null, `${cid}: アクセル使用が通る: ${err1}`)
        assert(s.players.p1.tegamoto.includes(cid), `${cid}: アクセル発揮後に手元へ置かれる`)
        assert(s.players.p1.hand.includes(IMAJIN), `${cid}: オープンから異魔神ブレイヴを手札に加えた`)
        assert(s.players.p1.hand.includes("LM16-01"), `${cid}: オープンから十冠スピリットを手札に加えた`)
        assert(s.players.p1.trashCards.includes(VANILLA), `${cid}: 残ったカードを破棄した`)

        // 続けて手元から召喚して e2（召喚時効果）を発火させ、手札の異魔神ブレイヴを無償召喚する
        const tegamotoIdx = s.players.p1.tegamoto.indexOf(cid)
        const err2 = handleAction(s, "p1", { type: "summon", handIndex: tegamotoIdx, fromTegamoto: true, cores: 1 })
        assert(err2 === null, `${cid}: 手元から召喚が通る: ${err2}`)
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === cid), `${cid}: 場に出た`)
        assert(
            s.players.p1.field.spirits.some((sp) => sp.cardId === IMAJIN) ||
                s.players.p1.field.combinedBraves.some((b) => b.cardId === IMAJIN),
            `${cid}: 召喚時効果で異魔神ブレイヴを無償召喚した`,
        )
    }

    // 対話ありでオープンを断る：デッキは減らず、手元には置かれる
    const sDecline = game("accel-decline", true)
    sDecline.players.p1.hand = ["BSC29-001"]
    sDecline.players.p1.deck = [IMAJIN, "LM16-01", VANILLA]
    assert(handleAction(sDecline, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BSC29-001-e1" }) === null, "アクセル使用開始")
    assert(sDecline.pendingChoice?.kind === "option", "オープンするか確認が出る")
    assert(handleAction(sDecline, "p1", { type: "resolveChoice" }) === null, "オープンを断る")
    assert(sDecline.players.p1.deck.length === 3, "オープンを断ったのでデッキは減っていない")
    assert(sDecline.players.p1.tegamoto.includes("BSC29-001"), "オープンを断ってもカードは手元へ置かれる")
}

console.log("=== 3. BSC29-004 茂上家の晩餐（e1: 自分スピリット破壊時に相手ネクサス破壊 / e2: アタック時に蟹/カニ/ガニ破壊） ===")
{
    const s = game("bsc29-004")
    putNexus(s, "p1", DINNER, 1) // Lv2
    const mySp = putSpirit(s, "p1", VANILLA, 1)
    const oppNx = putNexus(s, "p2", NEXUS, 0)
    destroySpirit(s, "p1", mySp.instanceId, "destroy")
    assert(!s.players.p2.field.nexuses.some((n) => n.instanceId === oppNx.instanceId), "e1: 自分スピリット破壊で相手ネクサスが破壊された")

    // e2: アタックステップで「蟹」を破壊、通常スピリットは破壊しない
    const attacker = putSpirit(s, "p1", VANILLA, 1)
    const crab = putSpirit(s, "p2", CRAB1, 1)
    const nonCrab = putSpirit(s, "p2", VANILLA, 1)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック宣言")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === crab.instanceId), "e2: 「蟹」を含む相手スピリットが破壊された")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === nonCrab.instanceId), "e2: 蟹/カニ/ガニを含まない相手スピリットは残る")

    // 「ガニ」も破壊対象になる
    const s2 = game("bsc29-004-gani")
    putNexus(s2, "p1", DINNER, 1)
    const attacker2 = putSpirit(s2, "p1", VANILLA, 1)
    const gani = putSpirit(s2, "p2", CRAB2, 1)
    s2.phase = "attack"
    assert(handleAction(s2, "p1", { type: "attack", instanceId: attacker2.instanceId }) === null, "ガニ対象アタック宣言")
    assert(!s2.players.p2.field.spirits.some((sp) => sp.instanceId === gani.instanceId), "e2: 「ガニ」を含む相手スピリットも破壊された")
}

console.log("=== 4. BSC29-006 コケツにいらずんばコージを得ず（e1: BP10000以上指定アタック / e2: ライフ減少時BP7000以下破壊） ===")
{
    // e1: BP10000以上の相手アルティメット（疲労状態含む・Q23634）に指定アタック可能／BP6000は不可
    const s = game("bsc29-006-e1")
    putNexus(s, "p1", KOKETSU, 0) // Lv1
    const att = putSpirit(s, "p1", VANILLA, 1)
    const bigUlt = putUlt(s, "p2", ULT, 3) // Lv4 BP10000
    bigUlt.isRested = true
    const smallUlt = putUlt(s, "p2", ULT, 1) // Lv3 BP6000
    s.phase = "attack"
    const errNg = handleAction(s, "p1", { type: "attack", instanceId: att.instanceId, targetSpiritInstanceId: smallUlt.instanceId })
    assert(errNg !== null, "e1: BP10000未満（6000）には指定アタックできない")
    const errOk = handleAction(s, "p1", { type: "attack", instanceId: att.instanceId, targetSpiritInstanceId: bigUlt.instanceId })
    assert(errOk === null, `e1: BP10000以上の疲労相手アルティメットに指定アタックできる（Q23634）: ${errOk}`)

    // e2: Lv2 相手のアタックステップ、相手によってライフ減少時にBP7000以下の相手スピリット破壊
    const s2 = game("bsc29-006-e2")
    putNexus(s2, "p1", KOKETSU, 1) // Lv2
    const oppSp = putSpirit(s2, "p2", VANILLA, 1) // BP1000 <= 7000
    endTurn(s2)
    s2.phase = "attack"
    assert(handleAction(s2, "p2", { type: "attack", instanceId: oppSp.instanceId }) === null, "相手アタック宣言")
    assert(handleAction(s2, "p1", { type: "pass" }) === null, "p1フラッシュパス")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "p2フラッシュパス")
    assert(handleAction(s2, "p1", { type: "takeLife" }) === null, "ライフで受ける")
    assert(!s2.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "e2: 相手アタックステップのライフ減少でBP7000以下の相手スピリットが破壊された")
}

console.log("=== 5. BSC29-015 クリムゾンストライク（e1: BP+10000＆真・激突＆ヴルムで2ドロー / e2: フラッシュBP+3000） ===")
{
    // e1 ヴルムあり
    const s = game("bsc29-015-wurm")
    const target = putSpirit(s, "p1", WURM, 1)
    const bpBefore = effectiveBp(s, "p1", target)
    s.players.p1.hand = [CRIMSON]
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(err === null, `e1 メイン使用が通る: ${err}`)
    assert(effectiveBp(s, "p1", target) === bpBefore + 10000, "e1: BP+10000 された")
    assert(spiritHasKeyword(s, "p1", target, "shinGekitotsu"), "e1: 【真・激突】が付与された")
    assert(s.players.p1.hand.length === 2, "e1: ヴルムがいるので2枚ドローした")

    // 真・激突のアタックで相手がライフ受けを拒否される（ブロック強制）
    const oppUlt = putUlt(s, "p2", ULT, 1)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: target.instanceId }) === null, "真・激突持ちでアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2フラッシュパス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1フラッシュパス")
    const lifeErr = handleAction(s, "p2", { type: "takeLife" })
    assert(lifeErr !== null, "e1: 【真・激突】によりアルティメットがいる相手はライフ受けできない")
    assert(handleAction(s, "p2", { type: "block", instanceId: oppUlt.instanceId }) === null, "e1: アルティメットでブロックできる")

    // e1 ヴルムなし
    const s2 = game("bsc29-015-nowurm")
    const target2 = putSpirit(s2, "p1", VANILLA, 1)
    s2.players.p1.hand = [CRIMSON]
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "ヴルムなしでメイン使用")
    assert(s2.players.p1.hand.length === 0, "e1: ヴルムがいないのでドローしない")
    assert(effectiveBp(s2, "p1", target2) === 11000, "e1: ヴルムな���でもBP+10000は適用")

    // e2 フラッシュ効果 BP+3000
    const s3 = game("bsc29-015-flash")
    const sp3 = putSpirit(s3, "p1", VANILLA, 1)
    const bp3 = effectiveBp(s3, "p1", sp3)
    s3.players.p1.hand = [CRIMSON]
    assert(handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "e2 フラッシュ使用")
    assert(effectiveBp(s3, "p1", sp3) === bp3 + 3000, "e2: BP+3000 された")
}

console.log("=== 6. BSC29-017 ライジングサン（アポロなし：選択モード / アポロあり：BP合計10000破壊＋相手ネクサス破壊） ===")
{
    // アポロなし（対話ありでモード0：BP合計5000まで破壊）
    const s1 = game("bsc29-017-mode0", true)
    const oppSp1 = putSpirit(s1, "p2", VANILLA, 1) // BP1000
    const oppNx1 = putNexus(s1, "p2", NEXUS, 0)
    s1.players.p1.hand = [RISING]
    assert(handleAction(s1, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "アポロなしでフラッシュ使用")
    assert(s1.pendingChoice?.kind === "option", "モード選択待ちになる")
    const mode0 = s1.pendingChoice?.options?.[0]
    assert(mode0 !== undefined && handleAction(s1, "p1", { type: "resolveChoice", option: mode0 }) === null, "モード0を選ぶ")
    for (let i = 0; i < 6 && s1.pendingChoice !== null; i++) {
        const ch = s1.pendingChoice
        if (ch.kind === "target") {
            const already = ch.selectedIds?.includes(oppSp1.instanceId) === true
            const pick = !already && ch.candidates.includes(oppSp1.instanceId) ? oppSp1.instanceId : undefined
            assert(handleAction(s1, ch.pid, { type: "resolveChoice", ...(pick ? { instanceId: pick } : {}) }) === null, "破壊対象選択")
        } else {
            break
        }
    }
    assert(!s1.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp1.instanceId), "モード0で相手スピリット破壊")
    assert(s1.players.p2.field.nexuses.some((n) => n.instanceId === oppNx1.instanceId), "モード0では相手ネクサスは残る")

    // アポロなし（対話ありでモード1：相手ネクサス1つ破壊）
    const s2 = game("bsc29-017-mode1", true)
    const oppSp2 = putSpirit(s2, "p2", VANILLA, 1)
    const oppNx2 = putNexus(s2, "p2", NEXUS, 0)
    s2.players.p1.hand = [RISING]
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "モード1テスト開始")
    const mode1 = s2.pendingChoice?.options?.[1]
    assert(mode1 !== undefined && handleAction(s2, "p1", { type: "resolveChoice", option: mode1 }) === null, "モード1を選ぶ")
    for (let i = 0; i < 6 && s2.pendingChoice !== null; i++) {
        const ch = s2.pendingChoice
        if (ch.kind === "target") {
            const id = ch.candidates[0]
            assert(id !== undefined && handleAction(s2, ch.pid, { type: "resolveChoice", instanceId: id }) === null, "ネクサス選択")
        } else {
            break
        }
    }
    assert(s2.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp2.instanceId), "モード1では相手スピリットは残る")
    assert(!s2.players.p2.field.nexuses.some((n) => n.instanceId === oppNx2.instanceId), "モード1で相手ネクサス破壊")

    // アポロあり：かわりにBP合計10000まで相手スピリット破壊＋相手ネクサス1つ破壊
    const s3 = game("bsc29-017-apollo")
    putSpirit(s3, "p1", APOLLO, 1)
    const oppSp3a = putSpirit(s3, "p2", VANILLA, 3) // Lv2 BP3000
    const oppSp3b = putSpirit(s3, "p2", VANILLA, 3) // Lv2 BP3000（合計6000 <= 10000）
    const oppNx3 = putNexus(s3, "p2", NEXUS, 0)
    s3.players.p1.hand = [RISING]
    assert(handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "アポロありでフラッシュ使用")
    assert(!s3.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp3a.instanceId), "アポロあり: 相手スピリット1体目破壊")
    assert(!s3.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp3b.instanceId), "アポロあり: 相手スピリット2体目破壊（合計6000）")
    assert(!s3.players.p2.field.nexuses.some((n) => n.instanceId === oppNx3.instanceId), "アポロあり: 相手ネクサスも同時に破壊")
}

console.log("すべてのチェックに合格しました 🎉（part1833）")
