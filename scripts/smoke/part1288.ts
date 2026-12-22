// smoke パート1288（#857：spread型コア除去で除去下限に達したスピリットが候補に残り、対話で残り回数が空回りする）
//
// インフェルノアイズ BS04-096（お互いのスピリット／ネクサスのコア4個をボイドへ。target:"spread"、
// chooser:"owner"）を、コア0個にならないホムライタチ BS27-002（coresProtected leaveAtLeast:1）がいる場で使う。
// 修正前は、床（1個）に達したホムライタチが候補に残り続け、対話で選び続けるたびに「コア0個をボイドに
// 置いた」で残り回数が消費され、他のスピリットに届かなかった。
import { act, assert, createGame, createInstance } from "./helpers"
import type { GameState, PlayerId } from "./helpers"

function setupMain(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.field.spirits = []
    s.players.p2.field.spirits = []
    s.players.p1.field.nexuses = []
    s.players.p2.field.nexuses = []
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    // 使用条件（シンボル2つ以上の自分のスピリット）を満たす置き物。自分の側の4個もここから取られる
    put(s, "p1", "BS04-010", 2)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores: number): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    return inst
}

// 立っている選択待ちをすべて手動で答える。target の選択では prefer の個体が候補にあればそれを、
// 無ければ候補の先頭を選ぶ。p2（コアを失う側）の target 選択の候補を onOppChoice に渡す
function driveChoices(s: GameState, prefer: (candidates: string[]) => string | undefined, onOppChoice?: (candidates: string[]) => void): void {
    for (let i = 0; i < 50 && s.pendingChoice && !s.winner; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "target") {
            if (pc.pid === "p2") onOppChoice?.(pc.candidates)
            const id = prefer(pc.candidates) ?? pc.candidates[0]!
            assert(act(s, pc.pid, { type: "resolveChoice", instanceId: id }) === null, "対象の選択に答えられる")
        } else if (pc.kind === "option") {
            assert(act(s, pc.pid, { type: "resolveChoice", option: pc.options![0]! }) === null, "選択肢に答えられる")
        } else {
            assert(act(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices![0]! }) === null, "カードの選択に答えられる")
        }
    }
    assert(s.pendingChoice === null, "選択待ちが残らず効果が終わる（詰まらない）")
}

console.log("=== (a) 非対話：床のホムライタチ＋通常スピリット。通常スピリットから取れる ===")
{
    const s = setupMain("spread-floor-auto")
    const homura = put(s, "p2", "BS27-002", 1) // 最初から床（1個）
    put(s, "p2", "BS01-001", 3)
    s.players.p1.hand = ["BS04-096"]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "インフェルノアイズを使用")
    assert(homura.cores === 1, "ホムライタチは床の1個のまま")
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0] === homura, "通常スピリットは3個取られて消滅し、ホムライタチだけが残る")
    assert(!s.log.some((l) => l.includes("コア0個をボイドに置いた")), "「コア0個をボイドに置いた」のログが出ない")
}

console.log("=== (a) 対話：床のホムライタチは相手側の候補に出ず、他のスピリットから取れる ===")
{
    const s = setupMain("spread-floor-interactive")
    s.interactiveTargets = true
    const homura = put(s, "p2", "BS27-002", 1) // 最初から床（1個）
    const goradon = put(s, "p2", "BS01-001", 3)
    const other = put(s, "p2", "BS01-001", 3)
    s.players.p1.hand = ["BS04-096"]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "インフェルノアイズを使用")
    let oppChoiceSeen = false
    driveChoices(
        s,
        (candidates) => (candidates.includes(goradon.instanceId) ? goradon.instanceId : undefined),
        (candidates) => {
            oppChoiceSeen = true
            assert(!candidates.includes(homura.instanceId), "床に達したホムライタチは候補に出ない")
        },
    )
    assert(oppChoiceSeen, "相手側の対象選択が立った")
    assert(homura.cores === 1, "ホムライタチは床の1個のまま")
    assert(!s.players.p2.field.spirits.includes(goradon), "ゴラドンは3個取られて消滅した")
    assert(other.cores === 2, "残り1個はもう1体から取れた（合計4個に届いた）")
    assert(!s.log.some((l) => l.includes("コア0個をボイドに置いた")), "「コア0個をボイドに置いた」のログが出ない")
}

console.log("=== (b) 対話：ホムライタチ（コア3）は床まで取れてから、残りは他のスピリットへ移る ===")
{
    const s = setupMain("spread-floor-partway")
    s.interactiveTargets = true
    const homura = put(s, "p2", "BS27-002", 3)
    const goradon = put(s, "p2", "BS01-001", 2)
    s.players.p1.hand = ["BS04-096"]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "インフェルノアイズを使用")
    // ホムライタチが候補にいる間はホムライタチを選び続ける（修正前は床到達後の2回が空回りした）
    driveChoices(s, (candidates) => (candidates.includes(homura.instanceId) ? homura.instanceId : goradon.instanceId))
    assert(homura.cores === 1, "ホムライタチは床の1個まで取られた")
    assert(!s.players.p2.field.spirits.includes(goradon), "残り2個はゴラドンから取れて消滅した（空回りしなかった）")
    assert(!s.log.some((l) => l.includes("コア0個をボイドに置いた")), "「コア0個をボイドに置いた」のログが出ない")
}

console.log("=== (c) 候補が床のスピリットだけなら、効果は詰まらずに終わる ===")
{
    const s = setupMain("spread-floor-only")
    s.interactiveTargets = true
    const homura = put(s, "p2", "BS27-002", 1) // 相手の場は床のホムライタチだけ
    s.players.p1.hand = ["BS04-096"]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "インフェルノアイズを使用")
    driveChoices(s, () => undefined)
    assert(homura.cores === 1, "ホムライタチは床の1個のまま")
    assert(s.players.p2.field.spirits.length === 1, "ホムライタチは場に残る")
}

console.log("すべてのチェックに合格しました 🎉（part1288）")
