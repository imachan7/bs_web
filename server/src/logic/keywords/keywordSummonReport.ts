// の解決中に起きたこと（召喚が実際に起きたか、残りを手札に加えて
// もう1度が決まったか）を、解決を包む keywordRepeatWrap の報告へ書き、
// keywordRepeatAfter の引数として渡すための受け渡し（§4.2 D・E）。
// 場に残っているかを見て推し量らない。召喚の完了点（revealAction）と
// 残りの置き換え（moveCards）がここへ報告する。
//
// 解決が選択待ちで止まっている間は包みの報告が無いので、再開スタックに積まれた
// keywordRepeatAfter の action 自体へ書き込む（action で運ぶ形は同じ）。
import type { GameState, Keyword, PlayerId} from "../../type"

export type KeywordThenRepeat = { sourceInstanceId: string; sourceCardId: string}

export type KeywordWrapReport = {
owner: PlayerId
keyword: Keyword
instanceId: string
summoned: boolean
thenRepeat?: KeywordThenRepeat
}

// いま解決中の包み。入れ子（召喚時効果の中で同じキーワードを発揮させる等）では
// 内側が上に来るので、報告は一致する一番内側の包みに書く
const activeWraps: KeywordWrapReport[] = []

export function beginKeywordWrap(report: KeywordWrapReport): void {
activeWraps.push(report)
}

export function endKeywordWrap(report: KeywordWrapReport): void {
const i = activeWraps.lastIndexOf(report)
if (i >= 0) activeWraps.splice(i, 1)
}

function markAfterFrames(
state: GameState,
owner: PlayerId,
keyword: Keyword,
instanceId: string,
mark: (action: { summoned: boolean; thenRepeat?: KeywordThenRepeat}) => void,
): void {
for (const frame of state.resumeStack) {
if (frame.kind!== "action" || frame.actorPid!== owner) continue
const action = frame.action
if (action.type!== "keywordRepeatAfter" || action.keyword!== keyword || action.instanceId!== instanceId) continue
mark(action)
}
}

// そのキーワードの召喚が実際に起きた（召喚した個体が出た）ことの報告。
// sourceInstanceId はキーワードを発揮した個体
export function noteKeywordSummoned(
state: GameState,
owner: PlayerId,
keyword: Keyword,
sourceInstanceId: string | undefined,
): void {
if (sourceInstanceId === undefined) return
for (let i = activeWraps.length - 1; i >= 0; i--) {
const report = activeWraps[i]!
if (report.owner === owner && report.keyword === keyword && report.instanceId === sourceInstanceId) {
report.summoned = true
break
}
}
markAfterFrames(state, owner, keyword, sourceInstanceId, (action) => {
action.summoned = true
})
}

// 残りを手札に加えたことで「もう1度」が決まったことの報告（keywordRevealRest thenRepeat）
export function noteKeywordThenRepeat(
state: GameState,
owner: PlayerId,
keyword: Keyword,
sourceInstanceId: string | undefined,
thenRepeat: KeywordThenRepeat,
): void {
if (sourceInstanceId === undefined) return
for (let i = activeWraps.length - 1; i >= 0; i--) {
const report = activeWraps[i]!
if (report.owner === owner && report.keyword === keyword && report.instanceId === sourceInstanceId) {
report.thenRepeat = thenRepeat
break
}
}
markAfterFrames(state, owner, keyword, sourceInstanceId, (action) => {
action.thenRepeat = thenRepeat
})
}
