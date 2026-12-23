// smoke パート1901（BS41 u20：白4枚 BS41-090・BS41-091・BS41-CP07・BS41-XX02 と部品4つ）
import {
    assert,
    createGame,
    createInstance,
    declareBlock,
    destroySpirit,
    draw,
    effectiveBp,
    endTurn,
    fireStepTriggers,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { handGainDenial } from "../../server/src/logic/handGate"
import { validateAttack } from "../../server/src/logic/RuleValidator"

const C090 = "BS41-090" // フォートレスガード（白・マジック・コスト3）
const C091 = "BS41-091" // フェイタルダメージコントロール（白・マジック・コスト5）
const CP07 = "BS41-CP07" // 鉄騎皇イグドラシル（白・スピリット・コスト6・武装）
const XX02 = "BS41-XX02" // 道化神ドヴェルグ（白・スピリット・コスト5・道化神）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000・バニラ）
const ARMED = "BS01-084" // ガトリングスタンド（白・コスト3・武装・Lv1 BP3000）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・コスト4・アルティメット）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C090).name === "フォートレスガード" && getCard(C090).type === "magic", "C090はフォートレスガード")
    assert(getCard(C091).name === "フェイタルダメージコントロール" && getCard(C091).type === "magic", "C091はフェイタルダメージコントロール")
    assert(getCard(CP07).name === "鉄騎皇イグドラシル" && getCard(CP07).type === "spirit", "CP07は鉄騎皇イグドラシル")
    assert(getCard(XX02).name === "道化神ドヴェルグ" && getCard(XX02).type === "spirit", "XX02は道化神ドヴェルグ")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはロクケラトプス")
    assert(getCard(ARMED).name === "ガトリングスタンド" && getCard(ARMED).family.includes("武装"), "ARMEDは武装スピリット")
    assert(getCard(ULT).name === "アルティメット・ドラグサウルス" && getCard(ULT).type === "ultimate", "ULTはアルティメット")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function addSymbols(s: GameState, pid: PlayerId, instId: string, count: number): void {
    s.timedEffects.push({
        ownerPid: pid,
        target: { kind: "instance", instanceId: instId },
        until: "turn",
        content: [{ type: "symbolAdd", color: "red", count }],
    })
    refreshLevelAsOverrides(s)
}

console.log("=== 1. BS41-090 フォートレスガード：【煌臨中】ならBP+5000・疲労ブロック可・デッキの下へ戻る ===")
{
    const s = game("p1901-090-kourin", true)
    const atk = put(s, "p1", VANILLA, 1)
    const defKourin = put(s, "p2", ARMED, 1)
    defKourin.isRested = true
    defKourin.kourinOrigins = [VANILLA]
    const defPlain = put(s, "p2", VANILLA, 1)
    defPlain.isRested = true
    s.players.p2.hand = [C090]
    const deckBefore = s.players.p2.deck.length

    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.pendingChoice !== null, "090: 対象選択の対話が出る")
    handleAction(s, "p2", { type: "resolveChoice", instanceId: defKourin.instanceId })
    assert(s.pendingChoice === null, "090: 選択完了で再開される")

    assert(effectiveBp(s, "p2", defKourin) === 8000, `090: 【煌臨中】なのでBP+5000 (got ${effectiveBp(s, "p2", defKourin)})`)
    assert(s.players.p2.deck.length === deckBefore + 1 && s.players.p2.deck[s.players.p2.deck.length - 1] === C090, "090: 使用後デッキの一番下に戻る")
    assert(!s.players.p2.trashCards.includes(C090) && !s.players.p2.hand.includes(C090), "090: トラッシュにも手札にも無い")

    // 疲労状態でブロックできる
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "pass" })
    declareBlock(s, "p2", defKourin.instanceId)
    assert(s.battle?.blockerInstanceId === defKourin.instanceId, "090: 疲労状態でブロックできた")
}

console.log("=== 2. BS41-090 フォートレスガード：【煌臨中】でなければBPは上がらないが疲労ブロック可・デッキ下へ ===")
{
    const s = game("p1901-090-plain", true)
    const atk = put(s, "p1", VANILLA, 1)
    const defPlain = put(s, "p2", ARMED, 1)
    defPlain.isRested = true
    s.players.p2.hand = [C090]
    const deckBefore = s.players.p2.deck.length

    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.pendingChoice === null, "090: 候補1体なので自動で選ばれて完了")
    assert(effectiveBp(s, "p2", defPlain) === 3000, `090: 【煌臨中】でないのでBP+5000しない (got ${effectiveBp(s, "p2", defPlain)})`)
    assert(s.players.p2.deck.length === deckBefore + 1 && s.players.p2.deck[s.players.p2.deck.length - 1] === C090, "090: 非煌臨でもデッキ下へ戻る")

    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "pass" })
    declareBlock(s, "p2", defPlain.instanceId)
    assert(s.battle?.blockerInstanceId === defPlain.instanceId, "090: 非煌臨でも疲労状態でブロックできる")
}

console.log("=== 3. BS41-091 フェイタルダメージコントロール：シンボル3つアタックで聞かれ、使うと1だけ減る＋同ターン次も1＋次ターンは切れる ===")
{
    const s = game("p1901-091-atk", true)
    const atk1 = put(s, "p1", VANILLA, 1)
    const atk2 = put(s, "p1", VANILLA, 1)
    addSymbols(s, "p1", atk1.instanceId, 2) // 合計シンボル3
    addSymbols(s, "p1", atk2.instanceId, 2) // 合計シンボル3
    s.players.p2.hand = [C091, C091]
    s.players.p2.life = 5

    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk1.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2", "091: シンボル3つのアタックでp2に聞かれる")
    const useOpt = s.pendingChoice?.options?.find((o) => o.includes("フェイタルダメージコントロール"))
    assert(useOpt !== undefined, "091: 使用の選択肢がある")
    handleAction(s, "p2", { type: "resolveChoice", option: useOpt! })
    assert(s.players.p2.life === 4, `091: 使うとライフは1だけ減る (got ${s.players.p2.life})`)
    assert(s.players.p2.hand.length === 1 && s.players.p2.trashCards.includes(C091), "091: 1枚使用されてトラッシュにある")

    // 同じターンの次の3シンボルアタック：すでに1しか減らないので2枚目は聞かれず、1だけ減る（Q25544）
    handleAction(s, "p1", { type: "attack", instanceId: atk2.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    assert(s.pendingChoice === null, "091: 1しか減らないので2枚目の091は聞かれない")
    assert(s.players.p2.life === 3, `091: 同じターンの次のアタックも1だけ減る (got ${s.players.p2.life})`)

    // 次のターン（p2のターン→p1のターン）では効かない
    endTurn(s)
    endTurn(s)
    const atk3 = put(s, "p1", VANILLA, 1)
    addSymbols(s, "p1", atk3.instanceId, 1) // 合計シンボル2（091は聞かれない）
    s.players.p2.life = 5
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk3.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    assert(s.pendingChoice === null, "091: シンボル2つでは聞かれない")
    assert(s.players.p2.life === 3, `091: 次のターンは効かず2減る (got ${s.players.p2.life})`)
}

console.log("=== 4. BS41-091：残りライフ2でもシンボル3つなら聞かれる（Q29691）／断ると3減る ===")
{
    const s = game("p1901-091-lowlife", true)
    const atk = put(s, "p1", VANILLA, 1)
    addSymbols(s, "p1", atk.instanceId, 2) // シンボル3
    s.players.p2.hand = [C091]
    s.players.p2.life = 2

    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    assert(s.pendingChoice !== null, "091: 残りライフ2でもシンボル3つのアタックで聞かれる（Q29691）")
    const useOpt = s.pendingChoice?.options?.find((o) => o.includes("フェイタルダメージコントロール"))
    handleAction(s, "p2", { type: "resolveChoice", option: useOpt! })
    assert(s.players.p2.life === 1 && s.winner === null, `091: ライフ2→1で生き残る (life=${s.players.p2.life})`)

    // 断ると3減る
    const s2 = game("p1901-091-decline", true)
    const atk2 = put(s2, "p1", VANILLA, 1)
    addSymbols(s2, "p1", atk2.instanceId, 2)
    s2.players.p2.hand = [C091]
    s2.players.p2.life = 5
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "pass" })
    handleAction(s2, "p2", { type: "takeLife" })
    const declineOpt = s2.pendingChoice?.options?.find((o) => o.includes("使わない"))
    assert(declineOpt !== undefined, "091: 断る選択肢がある")
    handleAction(s2, "p2", { type: "resolveChoice", option: declineOpt! })
    assert(s2.players.p2.life === 2, `091: 断ると3減る (got ${s2.players.p2.life})`)
}

console.log("=== 4b. BS41-091：使ったあと、残りの1点をグロリアス・シープで守るかを聞き直す（アタック・効果） ===")
{
    const SHEEP = "BS35-X04" // 未の十二神皇グロリアス・シープ（デッキ6枚の破棄でライフが減らない）
    const flow = (seed: string, start: (s: ReturnType<typeof game>) => void): void => {
        const s = game(seed, true)
        put(s, "p2", SHEEP, 1)
        s.players.p2.hand = [C091]
        s.players.p2.life = 5
        const deck = s.players.p2.deck.length
        start(s)
        const use = s.pendingChoice?.options?.find((o) => o.includes("フェイタルダメージコントロール"))
        assert(use !== undefined && s.pendingChoice!.options!.some((o) => o.includes("デッキ上")), `${seed}: 最初はマジックとシープの両方から選べる`)
        handleAction(s, "p2", { type: "resolveChoice", option: use! })
        const guard = s.pendingChoice?.options?.find((o) => o.includes("デッキ上"))
        assert(guard !== undefined && s.players.p2.life === 5, `${seed}: 使った後、残りの1点をシープで守るか聞かれる`)
        handleAction(s, "p2", { type: "resolveChoice", option: guard! })
        assert(s.players.p2.life === 5 && s.players.p2.deck.length === deck - 6, `${seed}: ライフは減らず、デッキが6枚減る（ライフ${s.players.p2.life}）`)
        assert(s.pendingChoice === null, `${seed}: 選択待ちが残らない`)
    }
    flow("091-sheep-attack", (s) => {
        const atk = put(s, "p1", VANILLA, 1)
        addSymbols(s, "p1", atk.instanceId, 2)
        handleAction(s, "p1", { type: "nextPhase" })
        handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
        handleAction(s, "p2", { type: "pass" })
        handleAction(s, "p1", { type: "pass" })
        handleAction(s, "p2", { type: "takeLife" })
    })
    flow("091-sheep-effect", (s) => {
        const src = put(s, "p1", VANILLA, 1)
        handleAction(s, "p1", { type: "nextPhase" }) // シープは『相手のアタックステップ』だけ
        resolveAction(s, "p1", src, { type: "lifeCrush", count: 3, dest: "reserve" }, undefined, ["red"], "spirit")
    })
}

console.log("=== 5. BS41-091：3点の効果でも聞かれる／自分の効果で3点減るときも聞かれる／フラッシュ禁止なら出ない／トラッシュから戻せない ===")
{
    // 相手の3点効果
    const s = game("p1901-091-effect", true)
    s.players.p2.hand = [C091]
    s.players.p2.life = 5
    resolveAction(s, "p1", null, { type: "lifeCrush", count: 3, dest: "reserve" })
    assert(s.pendingChoice !== null, "091: 3点の効果でも聞かれる")
    const useOpt = s.pendingChoice?.options?.find((o) => o.includes("フェイタルダメージコントロール"))
    handleAction(s, "p2", { type: "resolveChoice", option: useOpt! })
    assert(s.players.p2.life === 4, `091: 効果3点も1だけ減る (got ${s.players.p2.life})`)

    // 自分の効果で自分のライフが3減るときも聞かれる
    const sOwn = game("p1901-091-own-effect", true)
    sOwn.players.p1.hand = [C091]
    sOwn.players.p1.life = 5
    resolveAction(sOwn, "p1", null, { type: "removeCores", side: "own", from: ["life"], to: "reserve", count: 3, lifeAsEffect: true })
    assert(sOwn.pendingChoice !== null, "091: 自分の効果でライフ3点減るときも候補に出る")

    // フラッシュ使用禁止の制約があると候補に出ない
    const sLock = game("p1901-091-locked", true)
    sLock.players.p2.hand = [C091]
    sLock.players.p2.life = 5
    sLock.timedEffects.push({
        ownerPid: "p1",
        target: { kind: "player", pid: "p2" },
        until: "turn",
        content: [{ type: "battleLock", lock: "flash" }],
    })
    resolveAction(sLock, "p1", null, { type: "lifeCrush", count: 3, dest: "reserve" })
    assert(sLock.pendingChoice === null && sLock.players.p2.life === 2, "091: フラッシュ禁止中は候補に出ずそのまま3減る")

    // トラッシュにある091は回収できない（Q25543）
    const sTrash = game("p1901-091-trash", false)
    sTrash.players.p1.trashCards = [C091]
    sTrash.players.p1.hand = []
    resolveAction(sTrash, "p1", null, { type: "moveCards", from: "trash", dest: "hand", count: 1, pick: { cardType: "magic" } })
    assert(sTrash.players.p1.trashCards.includes(C091) && !sTrash.players.p1.hand.includes(C091), "091: トラッシュから回収できない（Q25543）")
}

console.log("=== 6. BS41-CP07 鉄騎皇イグドラシル：召喚時（次の自分のスタートステップまで武装に相手効果耐性）・破壊時残る・Lv2アタック時 ===")
{
    const s = game("p1901-cp07-summon", false)
    const armed = put(s, "p1", ARMED, 1)
    const plain = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [CP07]
    s.players.p1.reserve = 10
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 2 })
    const cp07 = s.players.p1.field.spirits.find((x) => x.cardId === CP07)!
    assert(cp07 !== undefined, "CP07: 召喚成功")

    // 相手の効果で破壊しようとする：武装2体は耐性で破壊されず、非武装は破壊される
    const oppSrc = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1, all: true, filter: { maxBp: 15000 } })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === armed.instanceId), "CP07: 武装スピリットは相手の効果を受けない")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === cp07.instanceId), "CP07: イグドラシル自身（武装）も相手の効果を受けない")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === plain.instanceId), "CP07: 武装以外は破壊される")

    // 相手のターンへ進めても耐性は続き、次の自分のスタートステップを過ぎると切れる
    endTurn(s) // p2のターン（main）
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1, all: true, filter: { maxBp: 15000 } })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === armed.instanceId), "CP07: 相手のターン中も武装は耐性あり")
    endTurn(s) // p1のターン（main まで進む＝スタートステップを過ぎた）
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1, all: true, filter: { maxBp: 15000 } })
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === armed.instanceId), "CP07: 次の自分のスタートステップ終了後は耐性が切れる")
}

console.log("=== 7. BS41-CP07：破壊時に相手S/U1体を手札に戻して同じ状態で残る（ターン1回・相手いなければ聞かれない・自効果破壊も可） ===")
{
    const s = game("p1901-cp07-revive", true)
    const cp07 = put(s, "p1", CP07, 1)
    cp07.isRested = true
    put(s, "p2", VANILLA, 1)
    const oppUlt = put(s, "p2", ULT, 3)

    // 1回目の破壊（自分の効果で破壊）：相手アルティメットを選んで手札に戻し、疲労状態のまま残る
    destroySpirit(s, "p1", cp07.instanceId, "destroy", { sourcePid: "p1", sourceType: "magic" })
    assert(s.pendingChoice !== null, "CP07: 破壊時に残る確認が出る（自効果破壊でも可）")
    const opt = s.pendingChoice?.options?.[0]
    assert(opt !== undefined, "CP07: 残る選択肢がある")
    handleAction(s, "p1", { type: "resolveChoice", option: opt! })
    assert(s.pendingChoice !== null, "CP07: 戻す相手を選ぶ選択が出る")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: oppUlt.instanceId })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === cp07.instanceId && x.isRested), "CP07: 同じ状態（疲労）でフィールドに残る")
    assert(s.players.p2.hand.includes(ULT) && s.players.p2.field.ultimates.length === 0, "CP07: 選んだ相手アルティメットが手札に戻った")

    // 同じターンの2回目の破壊：oncePerTurn なので聞かれず破壊される
    destroySpirit(s, "p1", cp07.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.pendingChoice === null, "CP07: 同ターン2回目は聞かれない")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === cp07.instanceId), "CP07: 同ターン2回目は破壊される")

    // 相手がいなければ聞かれない
    const sEmpty = game("p1901-cp07-no-opp", true)
    const cp07Empty = put(sEmpty, "p1", CP07, 1)
    destroySpirit(sEmpty, "p1", cp07Empty.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(sEmpty.pendingChoice === null && sEmpty.players.p1.field.spirits.length === 0, "CP07: 相手がいなければ聞かれず破壊される")

    // Lv2 アタック時：BP3000以下の相手スピリットすべてを手札に戻す（BP3001以上・アルティメットは戻らない）
    const sAtk = game("p1901-cp07-atk", false)
    const cp07Lv2 = put(sAtk, "p1", CP07, 2)
    const small = put(sAtk, "p2", ARMED, 1) // BP3000
    const big = put(sAtk, "p2", CP07, 1) // BP5000
    const ult = put(sAtk, "p2", ULT, 3) // アルティメット
    handleAction(sAtk, "p1", { type: "nextPhase" })
    handleAction(sAtk, "p1", { type: "attack", instanceId: cp07Lv2.instanceId })
    assert(!sAtk.players.p2.field.spirits.some((x) => x.instanceId === small.instanceId) && sAtk.players.p2.hand.includes(ARMED), "CP07: BP3000以下の相手スピリットが手札に戻る")
    assert(sAtk.players.p2.field.spirits.some((x) => x.instanceId === big.instanceId), "CP07: BP5000は戻らない")
    assert(sAtk.players.p2.field.ultimates.some((x) => x.instanceId === ult.instanceId), "CP07: アルティメットは戻らない")

    // Lv1 アタック時は発揮しない
    const sAtk1 = game("p1901-cp07-atk-lv1", false)
    const cp07Lv1 = put(sAtk1, "p1", CP07, 1)
    const small1 = put(sAtk1, "p2", ARMED, 1)
    handleAction(sAtk1, "p1", { type: "nextPhase" })
    handleAction(sAtk1, "p1", { type: "attack", instanceId: cp07Lv1.instanceId })
    assert(sAtk1.players.p2.field.spirits.some((x) => x.instanceId === small1.instanceId), "CP07: Lv1アタック時は戻らない")
}

console.log("=== 8. BS41-XX02 道化神ドヴェルグ：相手手札5枚以上でドロー/オープン/手元/歌/トラッシュ不可・バウンス可・自分は可 ===")
{
    const s = game("p1901-xx02-handgate", false)
    put(s, "p1", XX02, 1)

    // 相手手札5枚：ドローステップの通常ドローも止まる（Q6648）
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    draw(s, "p2", 1, true)
    assert(s.players.p2.hand.length === 5, `XX02: 相手手札5枚でドローステップの通常ドローが止まる (got ${s.players.p2.hand.length})`)

    // 相手手札5枚：トラッシュ・手元・オープン・フィールドの【歌】からも加えられない（Q6652）
    s.players.p2.trashCards = [ARMED]
    s.players.p2.tegamoto = [ARMED]
    s.players.p2.field.magics.push(createInstance(C090, s.turn, 0))
    resolveAction(s, "p2", null, { type: "moveCards", from: "trash", dest: "hand", count: 1 })
    assert(s.players.p2.hand.length === 5 && s.players.p2.trashCards.includes(ARMED), "XX02: トラッシュから手札に加えられない")
    resolveAction(s, "p2", null, { type: "moveCards", from: "tegamoto", dest: "hand", count: 1 })
    assert(s.players.p2.hand.length === 5 && s.players.p2.tegamoto.includes(ARMED), "XX02: 手元から手札に加えられない")
    resolveAction(s, "p2", null, { type: "moveCards", from: "fieldMagic", dest: "hand", count: 1 })
    assert(s.players.p2.hand.length === 5 && s.players.p2.field.magics.length === 1, "XX02: フィールドに置かれたマジック/【歌】から手札に加えられない")
    assert(handGainDenial(s, { pid: "p2", from: "revealed", cause: "effect" }) !== null, "XX02: オープンしたカードから手札に加えられない")

    // 場から手札に戻すのは止まらない
    const oppSp = put(s, "p2", ARMED, 1)
    resolveAction(s, "p1", null, { type: "return", to: "hand", count: 1 })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSp.instanceId) && s.players.p2.hand.length === 6, "XX02: 場のスピリットを手札に戻すのは止まらない")

    // 相手手札4枚ならドローステップで引ける
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA, VANILLA]
    draw(s, "p2", 1, true)
    assert(s.players.p2.hand.length === 5, "XX02: 相手手札4枚ならドローステップで引ける")

    // 相手手札4枚で2枚ドローは2枚とも引ける（Q6649）、その後5枚以上なので次のドローは止まる（Q6651）
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA, VANILLA]
    resolveAction(s, "p2", null, { type: "sequence", actions: [{ type: "draw", count: 2 }, { type: "draw", count: 2 }] })
    assert(s.players.p2.hand.length === 6, `XX02: 4枚から2ドローは2枚引け、次の2ドローは止まる (got ${s.players.p2.hand.length})`)

    // 自分（持ち主）の手札が5枚以上でも自分には効かない
    s.players.p1.hand = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    draw(s, "p1", 1, true)
    assert(s.players.p1.hand.length === 6, "XX02: 持ち主自身の手札には効かない")
}

console.log("=== 9. BS41-XX02：相手エンドステップ破棄（ライフ減少で不発）・Lv2アタック不可＆完全耐性 ===")
{
    // 相手手札4枚＆自分ライフ未減少 → 破棄する
    const s = game("p1901-xx02-end-ok", false)
    put(s, "p1", XX02, 1)
    s.turnPlayer = "p2"
    s.phase = "end"
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA, VANILLA]
    fireStepTriggers(s, "end")
    assert(s.players.p2.hand.length === 3, `XX02: 相手エンドステップで1枚破棄 (got ${s.players.p2.hand.length})`)

    // このターン自分のライフが減っていれば起きない
    const sLost = game("p1901-xx02-end-lost", false)
    put(sLost, "p1", XX02, 1)
    sLost.turnPlayer = "p2"
    sLost.phase = "end"
    sLost.players.p2.hand = [VANILLA, VANILLA, VANILLA, VANILLA]
    sLost.lifeLostThisTurn = { p1: true }
    fireStepTriggers(sLost, "end")
    assert(sLost.players.p2.hand.length === 4, "XX02: このターン自分のライフが減っていれば破棄されない")

    // 相手手札3枚以下なら起きない
    const sFew = game("p1901-xx02-end-few", false)
    put(sFew, "p1", XX02, 1)
    sFew.turnPlayer = "p2"
    sFew.phase = "end"
    sFew.players.p2.hand = [VANILLA, VANILLA, VANILLA]
    fireStepTriggers(sFew, "end")
    assert(sFew.players.p2.hand.length === 3, "XX02: 相手手札3枚以下なら破棄されない")

    // Lv2：アタック不可＆相手の効果を受けない／Lv1：アタック可＆効果を受ける
    const sLv2 = game("p1901-xx02-lv2", false)
    const d2 = put(sLv2, "p1", XX02, 3) // Lv2
    const oppSrc2 = put(sLv2, "p2", VANILLA, 1)
    handleAction(sLv2, "p1", { type: "nextPhase" })
    assert(validateAttack(sLv2, "p1", d2.instanceId) !== null, "XX02: Lv2はアタックできない")
    resolveAction(sLv2, "p2", oppSrc2, { type: "destroy", count: 1, all: true, filter: { maxBp: 15000 } })
    assert(sLv2.players.p1.field.spirits.some((x) => x.instanceId === d2.instanceId), "XX02: Lv2は相手の効果を受けない")

    const sLv1 = game("p1901-xx02-lv1", false)
    const d1 = put(sLv1, "p1", XX02, 1) // Lv1
    const oppSrc1 = put(sLv1, "p2", VANILLA, 1)
    handleAction(sLv1, "p1", { type: "nextPhase" })
    assert(validateAttack(sLv1, "p1", d1.instanceId) === null, "XX02: Lv1はアタックできる")
    resolveAction(sLv1, "p2", oppSrc1, { type: "destroy", count: 1, all: true, filter: { maxBp: 15000 } })
    assert(!sLv1.players.p1.field.spirits.some((x) => x.instanceId === d1.instanceId), "XX02: Lv1は相手の効果を受ける")
}

console.log("すべてのチェックに合格しました 🎉（part1901）")
