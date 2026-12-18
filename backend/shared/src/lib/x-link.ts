/*
 * X wraps (t.co) any URL with a scheme, and a bare domain whose TLD it knows.
 * shortcut: a hand-picked TLD list, not X's full one; extend it if X links a
 * TLD we miss. Skipped like X does: a domain glued to a word, @name.com,
 * #tag.com, $tkr.com and the domain half of an email address.
 */
const TLDS =
  "com|org|net|edu|gov|info|biz|io|co|app|dev|ai|me|xyz|online|site|shop|store|tech|blog|cloud|page|link|click|top|club|live|news|pro|mobi|name|tv|fm|gg|ly|to|sh|cc|us|uk|de|fr|es|it|nl|be|ch|at|se|no|dk|fi|pl|cz|pt|ie|ru|ua|in|cn|jp|kr|au|nz|ca|br|mx|ar|za|ng|ke|eg|tr|il|ae|sg|hk|tw|id|my|th|vn|ph|pk|bd|eu|asia|art|design|studio|agency|digital|media|world|life|space|fun|website|today|zone|works|network|systems|solutions|software|tools|ink|wtf|lol|so|is|im|vc|gl|fyi|new|one|run|sale|day";
const URL_RE = new RegExp(
  `(?<![a-z0-9@#$_.\\-/])(?:https?://[^\\s]+|(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\\.)+(?:${TLDS})(?![a-z0-9@_-])(?::\\d+)?(?:[/?#]\\S*)?)`,
  "i",
);

export function hasXLink(text: string | null | undefined): boolean {
  return !!text && URL_RE.test(text);
}

