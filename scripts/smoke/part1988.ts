// smoke パート1988（CB04-u05：CB04-057 ネガタロス（FC4-10）と CB04-070 デンライナー Lv2 同時離脱）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { CardInstance, GameAction, GameState, PlayerId } from "./helpers"
import type { EffectAction } from "../../server/src/type"
import { attachBrave } from "../../server/src/logic/brave"
import { bravesOf } from "../../shared/rules/level"

const NEGATAROS = "CB04-057" // ネガタロス（紫・ブレイヴ・コスト5・合体条件コスト4以上・呪鬼/道化）
const NEGA_FORM = "CB04-024" // 仮面ライダーネガ電王 ネガフォーム（紫・スピリット・コスト6・仮面）
const ETERNAL = "CB04-031" // 仮面ライダーエターナル（紫・スピリット・コスト8・入れ替わったとき疲労）
const DENLINER = "CB04-070" // デンライナー（白・ネクサス・コスト3・Lv2道化ブレイヴ離脱時手元）
const DENEB = "CB04-063" // デネブ（白・ブレイヴ・道化）
const MOMOTAROS = "CB04-064" // モモタロス（白・ブレイヴ・道化）
const NON_DOKE = "BS15-058" // ダブル・キャメル（白・ブレイヴ・非道化）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1）
const DECADE = "SD42-006" // 仮面ライダーディケイド（赤・コスト4・アタック時なし）
const COST8 = "BS01-025" // 要塞龍ギガ（赤・コスト8）
const IMAJIN8 = "BS39-056" // 奇術魔神（黄・異魔神ブレイヴ・右合体条件コスト8以上）
const NO_BOUNCE = "BS19-099" // フレイムフィールド（お互いのスピリットは効果で手札/デッキに戻らない）
const TRASH_FREEZE = "BS35-027" // トラッシュ凍結（相手トラッシュのスピリットカードは効果を受けない）
const IMMUNE_GRANT = "BS40-X05" // Lv3【煌臨中】自分の【煌臨中】スピリットすべてに一切の効果を受けない付与

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(NEGATAROS).name === "ネガタロス" && getCard(NEGATAROS).type === "brave", "CB04-057 はネガタロス（ブレイヴ）")
    assert(getCard(NEGA_FORM).name === "仮面ライダーネガ電王 ネガフォーム" && getCard(NEGA_FORM).cost === 6, "CB04-024 はネガフォーム（コスト6）")
    assert(getCard(ETERNAL).name === "仮面ライダーエターナル", "CB04-031 はエターナル")
    assert(getCard(DENLINER).name === "デンライナー" && getCard(DENLINER).type === "nexus", "CB04-070 はデンライナー")
    assert(getCard(DENEB).family.includes("道化") && getCard(MOMOTAROS).family.includes("道化"), "デネブ・モモタロスは道化")
    assert(!getCard(NON_DOKE).family.includes("道化"), "ダブル・キャメルは非道化")
    assert(getCard(COST8).cost === 8 && getCard(IMAJIN8).braveKind === "imajin", "コスト8スピリットと異魔神ブレイヴ")
}

type Pick = "skip" | "auto" | { option: string } | { optionIncludes: string }

function game(seed: string, interactive = false): GameState {
    const s = createGame(`1988-${seed}`, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.reserve = 12
        p.hand = []
        p.deck = Array.from({ length: 40 }, () => VANILLA)
        p.trashCards = []
        p.tegamoto = []
        p.soulCore = null
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    const f = s.players[pid].field
    const type = getCard(cardId).type
    if (type === "magic") f.magics.push(inst)
    else if (type === "nexus") f.nexuses.push(inst)
    else if (type === "ultimate") f.ultimates.push(inst)
    else f.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function combine(s: GameState, pid: PlayerId, host: CardInstance, cardId: string): CardInstance {
    const b = createInstance(cardId, s.turn, 0)
    attachBrave(s, pid, host, b, { summoned: true })
    refreshLevelAsOverrides(s)
    return b
}

function ok(s: GameState, pid: PlayerId, action: GameAction, label: string): void {
    const err = handleAction(s, pid, action)
    assert(err === null, `${label}（${err ?? "ok"}）`)
}

function answer(s: GameState, ...picks: Pick[]): void {
    for (let n = 0; s.pendingChoice && n < 60; n++) {
        const c = s.pendingChoice
        const p = picks.shift()
        const a: Extract<GameAction, { type: "resolveChoice" }> = { type: "resolveChoice" }
        if (p === "skip") {
            // 選ばない
        } else if (p && p !== "auto") {
            if ("option" in p) a.option = p.option
            else {
                const hit = (c.options ?? []).find((o) => o.includes(p.optionIncludes))
                assert(hit !== undefined, `選択肢に「${p.optionIncludes}」がある（候補: ${(c.options ?? []).join(" / ")}）`)
                a.option = hit!
            }
        } else if (c.kind === "target") {
            a.instanceId = c.candidates[0]!
        } else if (c.kind === "option") {
            a.option = c.options![0]!
        } else {
            a.cardIndex = c.cardIndices![0]!
        }
        const err = handleAction(s, c.pid, a)
        assert(err === null, `選択「${c.prompt}」に答えられる（${err ?? "ok"}）`)
    }
    assert(s.pendingChoice === null, "選択待ちが残らない")
}

function attack(s: GameState, inst: CardInstance, picks: Pick[] = [], pid: PlayerId = "p1"): void {
    s.turnPlayer = pid
    s.phase = "attack"
    ok(s, pid, { type: "attack", instanceId: inst.instanceId }, `${getCard(inst.cardId).name}でアタックできる`)
    answer(s, ...picks)
}

console.log("=== 1. CB04-057 ネガタロス（手札/トラッシュとの同状態入れ替え） ===")
{
    // 1a: 手札のネガフォームと入れ替え（元スピリット＋煌臨元が手札へ、ブレイヴ・コア・疲労・アタック継続、召喚時反応しない）
    const s = game("057-hand")
    const host = put(s, "p1", DECADE, 3)
    host.kourinOrigins = [VANILLA]
    combine(s, "p1", host, NEGATAROS)
    s.players.p1.hand = [NEGA_FORM]
    placeBurst(s, "p2", "BS14-055") // 召喚時効果発動後バースト（あるいは召喚反応）
    attack(s, host)
    assert(host.cardId === NEGA_FORM, "1a: ネガフォームに入れ替わった")
    assert(host.cores === 3 && host.isRested, "1a: コア数と疲労状態を引き継いだ")
    assert(bravesOf(s.players.p1, host).some((b) => b.cardId === NEGATAROS), "1a: ネガタロスが合体したまま")
    assert(s.battle?.attackerInstanceId === host.instanceId, "1a: アタックを継続している")
    assert(s.players.p1.hand.includes(DECADE) && s.players.p1.hand.includes(VANILLA), "1a: 元のスピリットと煌臨元が手札に戻った")
    assert(!s.players.p1.hand.includes(NEGA_FORM) && s.players.p1.trashCards.length === 0, "1a: 手札のネガフォームが消費されトラッシュは空")
    assert(s.players.p2.burst !== null, "1a: 召喚ではないので相手のバーストは発動しない")

    // 1b: トラッシュのネガフォームと入れ替え（元スピリット＋煌臨元がトラッシュへ）
    const t = game("057-trash")
    const hostT = put(t, "p1", DECADE, 2)
    hostT.kourinOrigins = [VANILLA]
    combine(t, "p1", hostT, NEGATAROS)
    t.players.p1.trashCards = [NEGA_FORM]
    attack(t, hostT)
    assert(hostT.cardId === NEGA_FORM, "1b: トラッシュのネガフォームに入れ替わった")
    assert(hostT.cores === 2 && hostT.isRested, "1b: コア数と疲労状態を引き継いだ")
    assert(bravesOf(t.players.p1, hostT).some((b) => b.cardId === NEGATAROS), "1b: ネガタロスが合体したまま")
    assert(t.battle?.attackerInstanceId === hostT.instanceId, "1b: アタックを継続している")
    assert(t.players.p1.trashCards.includes(DECADE) && t.players.p1.trashCards.includes(VANILLA), "1b: 元のスピリットと煌臨元がトラッシュへ置かれた")
    assert(!t.players.p1.trashCards.includes(NEGA_FORM) && t.players.p1.hand.length === 0, "1b: 手札は増えずトラッシュのネガフォームと入れ替わった")

    // 1c: 手札に戻せない効果（Q1139）：手札とは入れ替えられないが、トラッシュとは入れ替えられる
    const nb1 = game("057-nobounce-hand")
    const hNb1 = put(nb1, "p1", DECADE, 2)
    combine(nb1, "p1", hNb1, NEGATAROS)
    put(nb1, "p2", NO_BOUNCE, 0)
    nb1.players.p1.hand = [NEGA_FORM]
    attack(nb1, hNb1)
    assert(hNb1.cardId === DECADE && nb1.players.p1.hand.includes(NEGA_FORM), "1c: 手札に戻せない効果中は手札と入れ替えられない（Q1139）")

    const nb2 = game("057-nobounce-trash")
    const hNb2 = put(nb2, "p1", DECADE, 2)
    combine(nb2, "p1", hNb2, NEGATAROS)
    put(nb2, "p2", NO_BOUNCE, 0)
    nb2.players.p1.hand = [NEGA_FORM]
    nb2.players.p1.trashCards = [NEGA_FORM]
    attack(nb2, hNb2)
    assert(hNb2.cardId === NEGA_FORM, "1c: 手札に戻せない効果中でもトラッシュとは入れ替えられる")
    assert(nb2.players.p1.hand.includes(NEGA_FORM) && nb2.players.p1.trashCards.includes(DECADE), "1c: 手札のネガフォームは残り、元のスピリットがトラッシュへ")

    // 1d: トラッシュが効果を受けない（trashFrozen）：トラッシュとは入れ替えられないが、手札とは入れ替えられる
    const tf1 = game("057-trashfrozen-only")
    const hTf1 = put(tf1, "p1", DECADE, 2)
    combine(tf1, "p1", hTf1, NEGATAROS)
    put(tf1, "p2", TRASH_FREEZE, 1)
    tf1.players.p1.trashCards = [NEGA_FORM]
    attack(tf1, hTf1)
    assert(hTf1.cardId === DECADE && tf1.players.p1.trashCards.includes(NEGA_FORM), "1d: trashFrozen 中はトラッシュと入れ替えられない")

    const tf2 = game("057-trashfrozen-both")
    const hTf2 = put(tf2, "p1", DECADE, 2)
    combine(tf2, "p1", hTf2, NEGATAROS)
    put(tf2, "p2", TRASH_FREEZE, 1)
    tf2.players.p1.hand = [NEGA_FORM]
    tf2.players.p1.trashCards = [NEGA_FORM]
    attack(tf2, hTf2)
    assert(hTf2.cardId === NEGA_FORM && tf2.players.p1.hand.includes(DECADE) && tf2.players.p1.trashCards.includes(NEGA_FORM), "1d: trashFrozen 中は手札側だけと入れ替えられる")

    // 1e: 対象外（分身・一切の効果を受けない・スピリット状態単体）
    const bun = game("057-bunshin")
    const hBun = put(bun, "p1", DECADE, 2)
    hBun.bunshinOf = "dummy"
    combine(bun, "p1", hBun, NEGATAROS)
    bun.players.p1.hand = [NEGA_FORM]
    attack(bun, hBun)
    assert(hBun.cardId === DECADE, "1e: 分身スピリットは入れ替えられない")

    const imm = game("057-immune")
    const grant = put(imm, "p1", IMMUNE_GRANT, 5)
    grant.kourinOrigins = [VANILLA]
    const hImm = put(imm, "p1", DECADE, 2)
    hImm.kourinOrigins = [VANILLA]
    combine(imm, "p1", hImm, NEGATAROS)
    imm.players.p1.hand = [NEGA_FORM]
    imm.players.p1.trashCards = [NEGA_FORM]
    attack(imm, hImm)
    assert(hImm.cardId === DECADE, "1e: 一切の効果を受けないスピリットは入れ替えられない")

    const solo = game("057-solo")
    const bSolo = put(solo, "p1", NEGATAROS, 1)
    solo.players.p1.hand = [NEGA_FORM]
    attack(solo, bSolo)
    assert(bSolo.cardId === NEGATAROS, "1e: スピリット状態のネガタロス単体では発揮しない")

    // 1f: 入れ替え後に合体条件を満たさなくなった別ブレイヴが強制分離する
    const sep = game("057-separate")
    const hSep = put(sep, "p1", COST8, 3)
    combine(sep, "p1", hSep, NEGATAROS)
    const im = createInstance(IMAJIN8, sep.turn, 0)
    attachBrave(sep, "p1", hSep, im, { summoned: true, slot: "right" })
    refreshLevelAsOverrides(sep)
    assert(bravesOf(sep.players.p1, hSep).length === 2, "1f: 入れ替え前はネガタロスと奇術魔神の2枚が合体")
    sep.players.p1.hand = [NEGA_FORM]
    attack(sep, hSep)
    assert(hSep.cardId === NEGA_FORM, "1f: コスト6のネガフォームに入れ替わった")
    const leftBraves = bravesOf(sep.players.p1, hSep).map((b) => b.cardId)
    assert(leftBraves.includes(NEGATAROS) && !leftBraves.includes(IMAJIN8), "1f: 条件を満たすネガタロスは残り、コスト8以上の奇術魔神は分離した")
    assert(sep.players.p1.field.spirits.some((sp) => sp.cardId === IMAJIN8), "1f: 分離した奇術魔神はスピリット状態で場に残った（【チェンジ】と同じ分離処理）")

    // 1g: 相手の場の CB04-031（仮面ライダーエターナル）の「入れ替わったとき」が誘発する
    const et = game("057-eternal")
    const hEt = put(et, "p1", DECADE, 2, false)
    combine(et, "p1", hEt, NEGATAROS)
    put(et, "p2", ETERNAL, 2)
    et.players.p1.trashCards = [NEGA_FORM]
    // 回復状態から直接 swapSelfWithZone を解決して、エターナルが入れ替わったスピリットを疲労させることを確認
    resolveAction(
        et,
        "p1",
        hEt,
        { type: "sequence", actions: [{ type: "swapSelfWithZone", zones: ["hand", "trash"], pick: { name: "仮面ライダーネガ電王 ネガフォーム" } }, { type: "settleDerived" }] },
        undefined,
        ["purple"],
        "spirit",
        undefined,
        undefined,
        NEGATAROS,
    )
    assert(hEt.cardId === NEGA_FORM && hEt.isRested, "1g: 相手のエターナルの『入れ替わったとき』が誘発して入れ替わったスピリットを疲労させた")
    assert(et.log.some((l) => l.includes("エターナル")), "1g: ログにエターナルの効果が出ている")

    // 1h: 対話（interactiveTargets: true）での選択・断る・途中からの再開
    // 1h-1: 手札とトラッシュの両方にあるとき、トラッシュ側を選んで入れ替え
    const i1 = game("057-int-trash", true)
    const hI1 = put(i1, "p1", DECADE, 2)
    combine(i1, "p1", hI1, NEGATAROS)
    i1.players.p1.hand = [NEGA_FORM]
    i1.players.p1.trashCards = [NEGA_FORM]
    i1.turnPlayer = "p1"
    i1.phase = "attack"
    ok(i1, "p1", { type: "attack", instanceId: hI1.instanceId }, "1h-1: アタック宣言")
    assert(i1.pendingChoice !== null && i1.pendingChoice.confirm === true, "1h-1: まず発動確認が出る")
    ok(i1, "p1", { type: "resolveChoice", option: i1.pendingChoice!.options![0]! }, "1h-1: 発動する")
    assert(i1.pendingChoice !== null && i1.pendingChoice.kind === "option" && i1.pendingChoice.optional === true, "1h-1: 入れ替え先の選択が出る")
    assert(
        (i1.pendingChoice!.options ?? []).some((o) => o.includes("手札")) &&
            (i1.pendingChoice!.options ?? []).some((o) => o.includes("トラッシュ")),
        "1h-1: 手札とトラッシュの両方が選択肢に出る",
    )
    assert((i1.pendingChoice!.optionCards?.length ?? 0) === 2, "1h-1: optionCards が2件付いている")
    answer(i1, { optionIncludes: "トラッシュ" })
    assert(hI1.cardId === NEGA_FORM && i1.players.p1.trashCards.includes(DECADE) && i1.players.p1.hand.includes(NEGA_FORM), "1h-1: トラッシュ側と入れ替わった")

    // 1h-2: 選択画面で断る
    const i2 = game("057-int-decline-pick", true)
    const hI2 = put(i2, "p1", DECADE, 2)
    combine(i2, "p1", hI2, NEGATAROS)
    i2.players.p1.hand = [NEGA_FORM]
    i2.players.p1.trashCards = [NEGA_FORM]
    attack(i2, hI2, ["auto", "skip"])
    assert(hI2.cardId === DECADE && i2.players.p1.hand.includes(NEGA_FORM) && i2.players.p1.trashCards.includes(NEGA_FORM), "1h-2: カード選択画面で断ると入れ替わらない")

    // 1h-3: 発動確認で断る
    const i3 = game("057-int-decline-confirm", true)
    const hI3 = put(i3, "p1", DECADE, 2)
    combine(i3, "p1", hI3, NEGATAROS)
    i3.players.p1.hand = [NEGA_FORM]
    i3.players.p1.trashCards = [NEGA_FORM]
    attack(i3, hI3, ["skip"])
    assert(hI3.cardId === DECADE, "1h-3: 発動確認で断ると入れ替わらない")

    // 1h-4: 途中からの再開（選択待ちの間にトラッシュ凍結が掛かったらトラッシュ側を選んでも入れ替わらない）
    const i4 = game("057-int-resume-frozen", true)
    const hI4 = put(i4, "p1", DECADE, 2)
    combine(i4, "p1", hI4, NEGATAROS)
    i4.players.p1.hand = [NEGA_FORM]
    i4.players.p1.trashCards = [NEGA_FORM]
    i4.turnPlayer = "p1"
    i4.phase = "attack"
    ok(i4, "p1", { type: "attack", instanceId: hI4.instanceId }, "1h-4: アタック宣言")
    ok(i4, "p1", { type: "resolveChoice", option: i4.pendingChoice!.options![0]! }, "1h-4: 発動する")
    put(i4, "p2", TRASH_FREEZE, 1) // 選択待ちの間にトラッシュが効果を受けなくなった
    answer(i4, { optionIncludes: "トラッシュ" })
    assert(hI4.cardId === DECADE && i4.players.p1.trashCards.includes(NEGA_FORM), "1h-4: 再開時にトラッシュ凍結なら入れ替わらない")
}

console.log("=== 2. CB04-070 デンライナー Lv2（2体以上同時離脱の表テスト） ===")
{
    type LeaveKind = "destroy" | "vanish" | "returnHand" | "returnDeck"
    type Shape = "twoSpirit" | "twoCombined" | "oneEach"

    const runOpponentLeave = (s: GameState, kind: LeaveKind, targets: CardInstance[]): void => {
        const ids = targets.map((t) => t.instanceId)
        let action: EffectAction
        if (kind === "destroy") {
            action = { type: "destroy", count: ids.length, all: true, filter: { instanceIn: ids } }
        } else if (kind === "vanish") {
            action = { type: "removeCores", from: ["spirit"], target: "all", count: 5, to: "reserve", filter: { instanceIn: ids } }
        } else if (kind === "returnHand") {
            action = { type: "return", to: "hand", count: ids.length, all: true, filter: { instanceIn: ids } }
        } else {
            action = { type: "return", to: "deckBottom", count: ids.length, all: true, filter: { instanceIn: ids } }
        }
        resolveAction(s, "p2", null, { type: "sequence", actions: [action, { type: "settleDerived" }] }, undefined, ["red"], "spirit")
    }

    const answerTegamotoAll = (s: GameState): void => {
        for (let n = 0; s.pendingChoice && n < 60; n++) {
            const c = s.pendingChoice
            const a: Extract<GameAction, { type: "resolveChoice" }> = { type: "resolveChoice" }
            if (c.orderPick) {
                a.order = [...c.orderPick.keys]
            } else if (c.kind === "option") {
                const tego = (c.options ?? []).find((o) => o.includes("手元に置く"))
                a.option = tego ?? c.options![0]!
            } else if (c.kind === "target") {
                a.instanceId = c.candidates[0]!
            } else {
                a.cardIndex = c.cardIndices![0]!
            }
            const err = handleAction(s, c.pid, a)
            assert(err === null, `070 選択「${c.prompt}」に答えられる（${err ?? "ok"}）`)
        }
        assert(s.pendingChoice === null, "070 選択待ちが残らない")
    }

    const leaves: LeaveKind[] = ["destroy", "vanish", "returnHand", "returnDeck"]
    const shapes: Shape[] = ["twoSpirit", "twoCombined", "oneEach"]

    for (const kind of leaves) {
        for (const shape of shapes) {
            const s = game(`070-${kind}-${shape}`, true)
            put(s, "p1", DENLINER, 1) // Lv2
            const targets: CardInstance[] = []
            if (shape === "twoSpirit") {
                targets.push(put(s, "p1", DENEB, 1), put(s, "p1", MOMOTAROS, 1))
            } else if (shape === "twoCombined") {
                const h1 = put(s, "p1", DECADE, 1)
                const h2 = put(s, "p1", DECADE, 1)
                combine(s, "p1", h1, DENEB)
                combine(s, "p1", h2, MOMOTAROS)
                targets.push(h1, h2)
            } else {
                const b1 = put(s, "p1", DENEB, 1)
                const h2 = put(s, "p1", DECADE, 1)
                combine(s, "p1", h2, MOMOTAROS)
                targets.push(b1, h2)
            }
            runOpponentLeave(s, kind, targets)
            answerTegamotoAll(s)
            assert(
                s.players.p1.tegamoto.includes(DENEB) && s.players.p1.tegamoto.includes(MOMOTAROS),
                `070（${kind} × ${shape}）：道化ブレイヴ2体とも手元に置ける（手元=${s.players.p1.tegamoto.join(",")}）`,
            )
            assert(s.players.p1.tegamoto.length === 2, `070（${kind} × ${shape}）：手元にちょうど2枚ある`)
        }
    }

    // 動かない場面：Lv1・自分の効果・非道化ブレイヴ
    const lv1 = game("070-lv1", true)
    put(lv1, "p1", DENLINER, 0) // Lv1
    const lv1b = put(lv1, "p1", DENEB, 1)
    runOpponentLeave(lv1, "destroy", [lv1b])
    answerTegamotoAll(lv1)
    assert(lv1.players.p1.tegamoto.length === 0, "070: Lv1 では手元に置けない")

    const own = game("070-own", true)
    put(own, "p1", DENLINER, 1) // Lv2
    const ownb = put(own, "p1", DENEB, 1)
    resolveAction(own, "p1", null, { type: "destroy", count: 1, side: "own", filter: { instanceIn: [ownb.instanceId] } }, undefined, ["red"], "spirit")
    answerTegamotoAll(own)
    assert(own.players.p1.tegamoto.length === 0, "070: 自分の効果で離れても手元に置けない")

    const nonDoke = game("070-non-doke", true)
    put(nonDoke, "p1", DENLINER, 1) // Lv2
    const ndb = put(nonDoke, "p1", NON_DOKE, 1)
    runOpponentLeave(nonDoke, "destroy", [ndb])
    answerTegamotoAll(nonDoke)
    assert(nonDoke.players.p1.tegamoto.length === 0, "070: 系統：道化を持たないブレイヴは手元に置けない")
}

console.log("すべてのチェックに合格しました 🎉（part1988）")
