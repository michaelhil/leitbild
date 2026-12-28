/** Words that others follow: with a full stop, where whoever wrote them gave none. */
export const asSentence = (words: string): string => (/[.!?…][”"')]?$/.test(words.trimEnd()) ? words.trimEnd() : `${words.trimEnd()}.`)
