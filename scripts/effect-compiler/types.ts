// 効果文コンパイラの型（docs/design/EFFECT_COMPILER.md §4.6）。変えるときはメインループだけ
import type { Color, EffectDef } from "../../server/src/type"

export type Span = { start: number; end: number }   // CardData.effect の文字位置（end は含まない）

export type Block = {
    span: Span                      // 見出しから次の見出しの手前まで
    header: Span | null
    levels: number[] | null         // 見出しに Lv が無ければ null
    timing: "main" | "flash" | null // マジックの「メイン：」「フラッシュ：」
    heading: string | null          // 『』の中身
    keywords: { name: string; param: string | null; span: Span }[]   // 【強襲：2】→ name "強襲", param "2"
    whileCombined: boolean          // 【合体時】【合体中】
    burst: string | null            // 【バースト：…】の条件
    body: Span
}

export type Link = "then" | "also" | "ifResolved" | "pay" | "afterEffect" | "while" | null  // EFFECT_SPEC_RULES §2.3
export type Clause = { span: Span; text: string; linkToPrev: Link }

export type Unparsed = { span: Span; text: string; reason: string }   // reason は人が読む日本語。当たりかけた規則 id があれば書く
export type Ignored = { span: Span; why: "reminder" | "blank" }      // （）の注釈文・空行。効果を持たない

export type CompiledEntry = {
    effect: Omit<EffectDef, "id">   // id は cli が cardId-eN で振る
    spans: Span[]                   // この1件の根拠になった文字位置
    rules: string[]                 // 使った規則 id
}

export type CompileResult = {
    cardId: string
    entries: CompiledEntry[]
    unparsed: Unparsed[]
    ignored: Ignored[]
}

// effects を渡せない形にして、手書きの写しになるのを型で防ぐ（colors は【アクセル】の軽減色省略時の補完に使用）
export type CardInput = { cardId: string; type: string; effect: string; colors?: readonly Color[] | undefined }
export type CompileCard = (card: CardInput) => CompileResult

export type Parsed<T> = { value: T; rest: string; consumed: number; rule: string }
export type ParseContext = { block: Block; nouns: string[] }   // nouns：同じブロックで前の節までに出た名詞句（「その」の解決用）
export type PhraseParser<T> = (text: string, ctx: ParseContext) => Parsed<T> | null

// 開発用と確認用の弾（§5.7）。実装役は確認用のカードを読まない
// 2026-12-02 に BS16〜21・SD07〜24 を開発用へ移した：Uトリガー・アルティメット・【連鎖】・【強化】・【召喚条件】は
// BS19・SD19 以降にしか無く、旧い分け目では規則を作る手本が1枚も無かったため（EFFECT_COMPILER.md §5.7）
export const DEV_SETS = /^(BS0[1-9]|BS1[0-9]|BS2[01]|SD0[1-9]|SD1[0-9]|SD2[0-4]|STARTER)$/
