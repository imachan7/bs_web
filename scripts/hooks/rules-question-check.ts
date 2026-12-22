// Stop フック：応答の終わりで、ユーザーへの質問（「？」を含む段落）に当てはまる確定規則があれば、一度だけ突き返す。
// 規則が書いてあるのに確かめずに聞く、を記憶に頼らず止めるため（2026-12-10 ユーザーと決定。058-3 の『バトル時』）
import * as fs from "node:fs"
import { rulesForText } from "../rules-check"

type Entry = { type?: string; message?: { content?: unknown } }

function textOf(content: unknown): string {
    if (typeof content === "string") return content
    if (!Array.isArray(content)) return ""
    return content.map((b) => (b && typeof b === "object" && (b as { type?: string }).type === "text" ? (b as { text: string }).text : "")).join("\n")
}

// 最後のユーザーの発言より後の、アシスタントの文だけ（ツールの結果はユーザーの発言に数えない）
function lastReply(transcript: string): string {
    const lines = fs.readFileSync(transcript, "utf8").trim().split("\n")
    const out: string[] = []
    for (let i = lines.length - 1; i >= 0; i--) {
        let e: Entry
        try { e = JSON.parse(lines[i]!) } catch { continue }
        if (e.type === "user" && textOf(e.message?.content).trim() !== "") break
        if (e.type === "assistant") out.unshift(textOf(e.message?.content))
    }
    return out.join("\n")
}

function main(): void {
    const input = JSON.parse(fs.readFileSync(0, "utf8")) as { transcript_path?: string; stop_hook_active?: boolean }
    if (input.stop_hook_active || !input.transcript_path) return
    const paras = lastReply(input.transcript_path).split(/\n\s*\n/)
    // 質問で終わる段落と、その直前の段落（前提が書いてあることが多い）。文中に引用した「〜ですか？」は質問に数えない
    const asked = paras.flatMap((p, i) => (/[？?][*」）)\s]*$/.test(p.trim()) && !/[？?]」/.test(p.trim().slice(-3)) && /(読|解釈|処理順|よいですか|ますか|でしょうか)/.test(p) ? [paras[i - 1] ?? "", p] : []))
    if (asked.length === 0) return
    const hits = rulesForText(asked.join("\n"))
    if (hits.length === 0) return
    console.log(JSON.stringify({
        decision: "block",
        reason: `ユーザーへの質問に当てはまる確定規則が ${hits.length} 件ある。読んで、規則で答えが決まるなら質問を取り下げて規則に従う（決まらないときだけ、どの規則で決まらないかを添えて聞く）：\n${hits.map((h) => `- ${h}`).join("\n")}`,
    }))
}

main()
