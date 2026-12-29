// smoke パート2185（BS49 u07：BS49-027・BS49-031・BS49-033。W49-7 chooseActionMode viableOnly／W49-8 keepAndReturnRest grandwalker／W49-9 opponentCantUseTegamotoCards）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { tegamotoCardsBanned, tegamotoEffectsBanned } from "../../shared/rules/tegamotoBan"
import { burstActivationForbidden } from "../../shared/rules/constraints"

const C027 = "BS49-027" // ブラックマッハジーX（緑・スピリット・コスト3）
const C031 = "BS49-031" // 跳騎士クルバッタ（緑・スピリット・コスト4）
const C033 = "BS49-033" // 英雄獣兄弟ディオスクーロイ（緑・スピリット・コスト5）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const GW_GREEN = "BS45-X07" // 創界神ヘルメス（緑1色・創界神ネクサス）
const GW_MULTI = "BS47-XX02" // 創界神マナカ（6色・創界神ネクサス）
const GW_WHITE = "BS44-X09" // 創界神アルテミス（白・創界神ネクサス）
const GW_RED = "BS46-X09" // 創界神ゼウス（赤・創界神ネクサス）
const GW_PURPLE = "BS46-X10" // 創界神ヘラ（紫・創界神ネクサス）
const GW_CAP = "SD54-015" // 宇宙世紀憲章（【タイプ：フィールド】創界神へのコア増加ターン上限1）
const TEGAMOTO_IMMUNE = "BS48-086" // シヴァの破壊神殿（Lv2：自分の手元は相手の効果を受けない）
const ULTIMATE = "BS45-10thX02" // 究極神皇アルティメット・ゲイル・ビット（アルティメット）
const FLASH_MAGIC = "BS01-125" // フレイムダンス（赤・フラッシュマジック）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C027).name === "ブラックマッハジーX" && getCard(C027).type === "spirit", "BS49-027はブラックマッハジーX")
    assert(getCard(C031).name === "跳騎士クルバッタ" && getCard(C031).type === "spirit", "BS49-031は跳騎士クルバッタ")
    assert(getCard(C033).name === "英雄獣兄弟ディオスクーロイ" && getCard(C033).type === "spirit", "BS49-033は英雄獣兄弟ディオスクーロイ")
    assert(getCard(GW_GREEN).nexusKind === "grandwalker" && getCard(GW_GREEN).colors.length === 1 && getCard(GW_GREEN).colors[0] === "green", "BS45-X07は緑1色の創界神")
    assert(getCard(GW_MULTI).nexusKind === "grandwalker" && getCard(GW_MULTI).colors.includes("green") && getCard(GW_MULTI).colors.length > 1, "BS47-XX02は緑を含む多色創界神")
    assert(getCard(GW_WHITE).nexusKind === "grandwalker" && !getCard(GW_WHITE).colors.includes("green"), "BS44-X09は白の創界神")
    assert(getCard(ULTIMATE).type === "ultimate", "BS45-10thX02はアルティメット")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    const zone = getCard(cardId).type === "ultimate" ? s.players[pid].field.ultimates : s.players[pid].field.spirits
    zone.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGw(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putFieldMagic(s: GameState, pid: PlayerId, cardId: string): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, 0)
    s.players[pid].field.magics.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function pickSummonEffect027(s: GameState) {
    // 創界神の《神託》と同時誘発したときは《神託》を先に片付けて（スキップ）、ブラックマッハジーXの選択画面に進める
    for (let i = 0; i < 6; i++) {
        const pc = s.pendingChoice
        if (!pc) break
        if (pc.options?.some((o) => o.includes("ブラックマッハジーX"))) {
            const oracleOpt = pc.options.find((o) => !o.includes("ブラックマッハジーX")) ?? pc.options[0]!
            handleAction(s, "p1", { type: "resolveChoice", option: oracleOpt })
            continue
        }
        if (pc.prompt.includes("神託")) {
            handleAction(s, "p1", { type: "resolveChoice" })
            continue
        }
        break
    }
}

console.log("=== 1. BS49-027 召喚時：リザーブ/スピリット/緑の創界神ネクサス（W49-7） ===")
{
    // 動く：緑の創界神ネクサスがあるとき3択すべてが出て、創界神に置ける
    const s = game("027-gw", true)
    const gw = putGw(s, "p1", GW_GREEN, 0)
    s.players.p1.hand = [C027]
    const res = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(res === null, `027召喚成功: ${res}`)
    pickSummonEffect027(s)
    const gwBefore = gw.cores
    assert(s.pendingChoice !== null && s.pendingChoice.options?.length === 3, `027: 緑創界神ありで3択が出る（実際=${s.pendingChoice?.options?.length}）`)
    const gwOpt = s.pendingChoice!.options!.find((o) => o.includes("創界神"))!
    handleAction(s, "p1", { type: "resolveChoice", option: gwOpt })
    assert(gw.cores === gwBefore + 1, `027: 緑の創界神ネクサスにコア1個置かれた（前=${gwBefore}, 後=${gw.cores}）`)
}
{
    // 動く：このスピリット自身にも置ける
    const s = game("027-self", true)
    putGw(s, "p1", GW_MULTI, 0) // 緑を含む多色でも3択目が出る
    s.players.p1.hand = [C027]
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    pickSummonEffect027(s)
    assert(s.pendingChoice?.options?.length === 3, `027: 緑を含む多色創界神でも3択が出る（実際=${s.pendingChoice?.options?.length}）`)
    const spOpt = s.pendingChoice!.options!.find((o) => o.includes("スピリット"))!
    handleAction(s, "p1", { type: "resolveChoice", option: spOpt })
    const self027 = s.players.p1.field.spirits.find((sp) => sp.cardId === C027)!
    assert(self027.cores === 2, `027: このスピリット自身にコア1個置かれた（実際=${self027.cores}）`)
}
{
    // 動く：リザーブにも置ける／動かない：白の創界神しか無いときは3択目が出ない（2択）
    const s = game("027-no-green-gw", true)
    putGw(s, "p1", GW_WHITE, 0)
    s.players.p1.hand = [C027]
    const reserveBefore = s.players.p1.reserve
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    pickSummonEffect027(s)
    assert(s.pendingChoice?.options?.length === 2, `027: 緑創界神なしで2択のみ（実際=${s.pendingChoice?.options?.length}）`)
    assert(!s.pendingChoice!.options!.some((o) => o.includes("創界神")), "027: 緑でない創界神の選択肢が出ない")
    const resOpt = s.pendingChoice!.options!.find((o) => o.includes("リザーブ"))!
    handleAction(s, "p1", { type: "resolveChoice", option: resOpt })
    // 召喚コスト3 + 維持1 = 4消費、リザーブ+1
    assert(s.players.p1.reserve === reserveBefore - 4 + 1, `027: リザーブにコア1個置かれた（実際=${s.players.p1.reserve}）`)
}

console.log("=== 2. BS49-031-1 フラッシュ手元召喚＋相手創界神コア3個ボイド送り（spread） ===")
{
    // 動く：相手アタックステップのフラッシュで手元から通常コスト支払いで召喚し、別々の創界神から合計3個をボイドへ
    const s = game("031-flash-ok", false)
    s.turnPlayer = "p2"
    s.phase = "attack"
    const atk = putSpirit(s, "p2", VANILLA, 1)
    const gw1 = putGw(s, "p2", GW_RED, 2)
    const gw2 = putGw(s, "p2", GW_WHITE, 2)
    s.players.p1.tegamoto = [C031]
    const atkErr = handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
    assert(atkErr === null && s.battle !== null, `相手アタックでバトル開始: ${atkErr}`)
    const res = handleAction(s, "p1", { type: "summon", handIndex: 0, fromTegamoto: true, cores: 1, mode: { kind: "flashSummon", effectId: "BS49-031-e1" } })
    assert(res === null, `031-1: 手元からフラッシュ召喚成功: ${res}`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === C031), "031-1: フィールドに出た")
    assert(gw1.cores + gw2.cores === 1, `031-1: 相手創界神2つから合計3個ボイドへ（残り合計=${gw1.cores + gw2.cores}）`)
}
{
    // 動かない：メインステップでは手元フラッシュ召喚できない（通常召喚も不可）
    const s = game("031-flash-no-main", false)
    s.players.p1.tegamoto = [C031]
    const gw = putGw(s, "p2", GW_RED, 3)
    const res = handleAction(s, "p1", { type: "summon", handIndex: 0, fromTegamoto: true, cores: 1, mode: { kind: "flashSummon", effectId: "BS49-031-e1" } })
    assert(res !== null, "031-1: メインステップではフラッシュ召喚できない")
    assert(gw.cores === 3, "031-1: 召喚できなければコアも減らない")
}

console.log("=== 3. BS49-031-2 【アクセル】創界神2つ指定・残りを好きな順でデッキ下へ（W49-8） ===")
{
    // 動く（対話あり）：相手の創界神4つ（コア・ソウルコア・【転神】中を含む）→ 2つ指定 → 残り2つの順番を選んでデッキ下へ
    const s = game("031-accel-4gw", true)
    const gw1 = putGw(s, "p2", GW_RED, 2)
    const gw2 = putGw(s, "p2", GW_WHITE, 1)
    const gw3 = putGw(s, "p2", GW_PURPLE, 3)
    const gw4 = putGw(s, "p2", GW_GREEN, 2)
    gw4.tenshin = { bp: 10000, until: "turn" } // 【転神】中
    s.players.p2.soulCore = { zone: "instance", instanceId: gw3.instanceId } // gw3 にソウルコア1＋通常コア2
    const p2ReserveBefore = s.players.p2.reserve
    const deckLenBefore = s.players.p2.deck.length
    s.players.p1.hand = [C031]

    const res = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS49-031-e2" })
    assert(res === null, `031-2: アクセル使用成功: ${res}`)
    // 残す2つを選ぶ（gw1 と gw2 を残す）
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.candidates.length === 4, "031-2: 相手創界神4つが候補")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: gw1.instanceId })
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.candidates.length === 3, "031-2: 2つ目の選択待ち")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: gw2.instanceId })
    // 残り2つ（gw3, gw4）の順番を選択（gw4 を先、gw3 を後に＝一番下が gw3）
    assert(s.pendingChoice?.orderPick !== undefined && s.pendingChoice.orderPick.keys.length === 2, "031-2: 残る2つのデッキ下順番選択が出る")
    handleAction(s, "p1", { type: "resolveChoice", order: [`field:${gw4.instanceId}`, `field:${gw3.instanceId}`] })
    assert(s.pendingChoice === null, "031-2: 選択完了")
    assert(s.players.p2.field.grandwalkers.length === 2, `031-2: 相手の創界神は2つ残る（実際=${s.players.p2.field.grandwalkers.length}）`)
    assert(s.players.p2.field.grandwalkers.some((g) => g.instanceId === gw1.instanceId), "031-2: 指定したgw1が残る")
    assert(s.players.p2.field.grandwalkers.some((g) => g.instanceId === gw2.instanceId), "031-2: 指定したgw2が残る")
    assert(s.players.p2.deck.length === deckLenBefore + 2, "031-2: 2枚がデッキの下に戻った")
    assert(s.players.p2.deck[s.players.p2.deck.length - 2] === GW_GREEN && s.players.p2.deck[s.players.p2.deck.length - 1] === GW_PURPLE, "031-2: 選んだ順番（gw4→gw3）でデッキの下に入った")
    // コアの行き先：通常コアはボイド、ソウルコアはリザーブ（takeNexusOffField の共通経路）
    const soulAfter: string | undefined = s.players.p2.soulCore?.zone
    assert(soulAfter === "reserve" && s.players.p2.reserve === p2ReserveBefore + 1, "031-2: ソウルコアはリザーブへ、通常コアはボイドへ")
    assert(s.players.p1.tegamoto.includes(C031), "031-2: クルバッタはオープンして手元に置かれた")
}
{
    // 動かない：相手の創界神ネクサスが2つ以下なら何も戻らない（アクセル自体は解決して手元に置かれる）
    const s = game("031-accel-2gw", true)
    putGw(s, "p2", GW_RED, 2)
    putGw(s, "p2", GW_WHITE, 2)
    s.players.p1.hand = [C031]
    const res = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS49-031-e2" })
    assert(res === null, `031-2: 相手創界神2つでも使用成功: ${res}`)
    assert(s.pendingChoice === null, "031-2: 2つ以下なので選択待ちが出ない")
    assert(s.players.p2.field.grandwalkers.length === 2, "031-2: 2つ以下なので何も戻らない")
    assert(s.players.p1.tegamoto.includes(C031), "031-2: 手元には置かれる")
}

console.log("=== 4. BS49-033-1 手札にある間の相手効果耐性 ===")
{
    const s = game("033-hand-immune", false)
    s.players.p2.hand = [C033]
    resolveAction(s, "p1", null, { type: "discard", side: "opponent", from: "hand", count: 1 }, undefined, ["red"], "spirit")
    assert(s.players.p2.hand.includes(C033), "033-1: 手札にある間は相手の効果で破棄されない")
    // フィールドに出た後は相手の効果を受ける
    const onField = putSpirit(s, "p2", C033, 1)
    resolveAction(s, "p1", null, { type: "destroy", count: 1, filter: { maxBp: 10000 } }, undefined, ["red"], "spirit")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === onField.instanceId), "033-1: フィールドに出れば相手の効果で破壊される")
}

console.log("=== 5. BS49-033-2 緑の創界神がある間、相手は手元のカードを使えない（W49-9） ===")
{
    const s = game("033-tegamoto-ban", false)
    putSpirit(s, "p1", C033, 1) // Lv1
    const gw = putGw(s, "p1", GW_GREEN, 0)
    s.players.p2.tegamoto = [FLASH_MAGIC]
    assert(tegamotoCardsBanned(s, "p2", FLASH_MAGIC) !== null, "033-2: 緑の創界神がある間、相手は手元のカードを使えない")
    assert(tegamotoEffectsBanned(s, "p2", FLASH_MAGIC) !== null, "033-2: 手元で発揮する効果も止まる（Q7426）")
    assert(tegamotoCardsBanned(s, "p1", FLASH_MAGIC) === null, "033-2: 自分の手元は止めない")
    // Q7787：裏向きの手元バースト発動は「使用」ではないので止めない（burstActivationForbidden は false）
    assert(burstActivationForbidden(s, "p2", "ownLifeDamaged", FLASH_MAGIC) === false, "033-2: バースト発動は止めない（Q7787）")
    // 実際に相手が手元のマジックを使おうとしても拒否される
    s.turnPlayer = "p2"
    s.phase = "main"
    const castRes = handleAction(s, "p2", { type: "castMagic", handIndex: 0, fromTegamoto: true })
    assert(castRes !== null, "033-2: 相手の手元マジック使用が拒否される")

    // 手元耐性（BS48-086 Lv2）があれば使える
    const immuneNx = putNexus(s, "p2", TEGAMOTO_IMMUNE, 1) // Lv2
    assert(tegamotoCardsBanned(s, "p2", FLASH_MAGIC) === null, "033-2: 手元耐性があれば使える")
    s.players.p2.field.nexuses = s.players.p2.field.nexuses.filter((n) => n.instanceId !== immuneNx.instanceId)
    refreshLevelAsOverrides(s)
    assert(tegamotoCardsBanned(s, "p2", FLASH_MAGIC) !== null, "033-2: 手元耐性が消えれば再び止まる")

    // 緑の創界神ネクサスが無くなればすぐ使えるようになる
    s.players.p1.field.grandwalkers = s.players.p1.field.grandwalkers.filter((g) => g.instanceId !== gw.instanceId)
    refreshLevelAsOverrides(s)
    assert(tegamotoCardsBanned(s, "p2", FLASH_MAGIC) === null, "033-2: 緑の創界神が無くなればすぐ使える")
    // 白の創界神だけでは止まらない
    putGw(s, "p1", GW_WHITE, 0)
    assert(tegamotoCardsBanned(s, "p2", FLASH_MAGIC) === null, "033-2: 白の創界神だけでは止まらない")
}

function accept033AttackReturn(s: GameState, targetId: string) {
    // 任意効果の発揮確認（optional な 1択 option）や対象選択（target）を解決して、コア割り振り選択まで進める
    for (let i = 0; i < 4; i++) {
        const pc = s.pendingChoice
        if (!pc) break
        if (pc.kind === "target" && pc.candidates.includes(targetId)) {
            handleAction(s, "p1", { type: "resolveChoice", instanceId: targetId })
            continue
        }
        if (pc.kind === "option" && pc.optional && pc.options?.length === 1) {
            handleAction(s, "p1", { type: "resolveChoice", option: pc.options[0]! })
            continue
        }
        break
    }
}

console.log("=== 6. BS49-033-3 Lv2・Lv3アタック時：疲労相手を手元へ＋コア2個割り振り（W49-7） ===")
{
    // 動く（対話あり）：疲労状態の相手アルティメットを手元に置き、「自身1＋緑1色創界神1」を選ぶ
    const s = game("033-atk-split", true)
    const me = putSpirit(s, "p1", C033, 3) // Lv2
    const gw = putGw(s, "p1", GW_GREEN, 0)
    const oppUlt = putSpirit(s, "p2", ULTIMATE, 3)
    oppUlt.isRested = true
    s.phase = "attack"

    const atkErr = handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(atkErr === null, `033-3: アタック宣言成功: ${atkErr}`)
    assert(s.pendingChoice !== null && s.pendingChoice.optional === true, `033-3: 任意発揮の確認または任意対象選択が出る（kind=${s.pendingChoice?.kind}, opt=${s.pendingChoice?.optional}）`)
    accept033AttackReturn(s, oppUlt.instanceId)
    assert(s.pendingChoice?.options?.length === 3, `033-3: 緑1色創界神ありで3択が出る（実際=${s.pendingChoice?.options?.length}）`)
    const splitOpt = s.pendingChoice!.options!.find((o) => o.includes("1個と"))!
    handleAction(s, "p1", { type: "resolveChoice", option: splitOpt })
    assert(s.players.p2.tegamoto.includes(ULTIMATE), "033-3: 疲労状態の相手アルティメットが相手の手元に置かれた")
    assert(me.cores === 4 && gw.cores === 1, `033-3: 自身+1・緑1色創界神+1（実際: self=${me.cores}, gw=${gw.cores}）`)
}
{
    // 動く：緑1色創界神に上限1（SD54-015）があるとき、2個置く選択肢が出ず2択になる
    const s = game("033-atk-cap1", true)
    const me = putSpirit(s, "p1", C033, 3) // Lv2
    const gw = putGw(s, "p1", GW_GREEN, 0)
    putFieldMagic(s, "p2", GW_CAP) // ターン上限1個
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    oppSp.isRested = true
    s.phase = "attack"

    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    accept033AttackReturn(s, oppSp.instanceId)
    assert(s.pendingChoice?.options?.length === 2, `033-3: 上限1のときは2個置く選択肢が出ず2択（実際=${s.pendingChoice?.options?.length}）`)
    assert(!s.pendingChoice!.options!.some((o) => o.includes("創界神ネクサス1つにコア2個")), "033-3: 上限1で創界神に2個の選択肢が隠れる")
    const self2Opt = s.pendingChoice!.options!.find((o) => o.includes("このスピリットにコア2個"))!
    handleAction(s, "p1", { type: "resolveChoice", option: self2Opt })
    assert(me.cores === 5 && gw.cores === 0, `033-3: 自身+2（実際: self=${me.cores}, gw=${gw.cores}）`)
}
{
    // 動かない1：多色創界神（緑含む）しか無いときは、創界神に置く選択肢が出ず自身に2個のみ自動実行
    const s = game("033-atk-multi-gw", true)
    const me = putSpirit(s, "p1", C033, 3) // Lv2
    const multiGw = putGw(s, "p1", GW_MULTI, 0)
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    oppSp.isRested = true
    s.phase = "attack"

    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    accept033AttackReturn(s, oppSp.instanceId)
    assert(s.pendingChoice === null, "033-3: 緑1色創界神なしでは自身2個の1択のみなのでそのまま実行")
    assert(me.cores === 5 && multiGw.cores === 0, `033-3: 多色創界神には置けない（self=${me.cores}, multiGw=${multiGw.cores}）`)
}
{
    // 動かない2：回復状態の相手スピリットしかいないときは手元に置けずコアも置かれない
    const s = game("033-atk-not-rested", false)
    const me = putSpirit(s, "p1", C033, 3) // Lv2
    const gw = putGw(s, "p1", GW_GREEN, 0)
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    oppSp.isRested = false
    s.phase = "attack"

    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "033-3: 回復状態は手元に置けない")
    assert(me.cores === 3 && gw.cores === 0, "033-3: 手元に置けなければコアも置かれない")
}

console.log("✅ part2185 全チェック通過")
