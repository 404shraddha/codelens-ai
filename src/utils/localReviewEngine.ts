import type {
  CodeReviewRequest,
  CodeReviewResult,
  FocusArea,
  IssueSeverity,
  ReviewIssue,
  ReviewStrictness,
} from "../types/review";

interface AnalysisContext {
  code: string;
  lines: string[];
  language: string;
  focusAreas: Set<FocusArea>;
  strictness: ReviewStrictness;
  filename?: string;
}

const SEVERITY_WEIGHT: Record<IssueSeverity, number> = {
  Critical: 3.0,
  High: 2.0,
  Medium: 1.0,
  Low: 0.4,
};

/**
 * Infers the programming language from filename extension or code syntax patterns
 * when the user selects "Auto-detect".
 */
export function detectLanguage(
  code: string,
  requestedLanguage: string,
  filename?: string
): string {
  if (requestedLanguage && requestedLanguage !== "Auto-detect") {
    return requestedLanguage;
  }

  if (filename) {
    const ext = filename.split(".").pop()?.toLowerCase();
    const extMap: Record<string, string> = {
      py: "Python",
      js: "JavaScript",
      jsx: "JavaScript",
      ts: "TypeScript",
      tsx: "TypeScript",
      java: "Java",
      cpp: "C++",
      cc: "C++",
      cxx: "C++",
      c: "C",
      h: "C",
      hpp: "C++",
      cs: "C#",
      go: "Go",
      rb: "Ruby",
      php: "PHP",
      html: "HTML",
      htm: "HTML",
      css: "CSS",
      scss: "CSS",
      sql: "SQL",
      rs: "Rust",
      swift: "Swift",
      kt: "Kotlin",
      sh: "Shell / Bash",
      bash: "Shell / Bash",
    };
    if (ext && extMap[ext]) return extMap[ext];
  }

  if (/^\s*(def |class |import |from .+ import )/m.test(code) || /\belif\b|:\s*\n\s{4}/.test(code)) {
    return "Python";
  }
  if (/:\s*(string|number|boolean|void|unknown|any)\b|\binterface\s+\w+\s*\{/.test(code)) {
    return "TypeScript";
  }
  if (/\b(const|let|var|require\(|module\.exports|=>|router\.)\b/.test(code)) {
    return "JavaScript";
  }
  if (/\bpublic\s+class\b|System\.out\.println/.test(code)) {
    return "Java";
  }
  if (/#include\s*<|std::|cout\s*<</.test(code)) {
    return "C++";
  }
  if (/\bpackage\s+main\b|\bfunc\s+\w+\(/.test(code)) {
    return "Go";
  }
  if (/^\s*(SELECT|INSERT|UPDATE|DELETE|CREATE TABLE)\b/im.test(code)) {
    return "SQL";
  }
  if (/<!doctype html|<html\b|<div\b/i.test(code)) {
    return "HTML";
  }
  if (/<\?php\b/.test(code)) {
    return "PHP";
  }
  if (/[.#][\w-]+\s*\{[^}]*:[^}]*\}/s.test(code)) {
    return "CSS";
  }

  return "General Code";
}

function adaptTone(
  strictness: ReviewStrictness,
  friendlyText: string,
  standardText: string,
  strictText: string
): string {
  if (strictness === "friendly") return friendlyText;
  if (strictness === "strict") return strictText;
  return standardText;
}

function formatLineRef(lineNums: number[]): string {
  const unique = Array.from(new Set(lineNums)).sort((a, b) => a - b);
  if (unique.length === 0) return "";
  if (unique.length === 1) return `Line ${unique[0]}`;
  if (unique.length <= 3) return `Lines ${unique.join(", ")}`;
  return `Lines ${unique[0]}-${unique[unique.length - 1]}`;
}

function checkBalancedDelimiters(lines: string[]): number | null {
  const stack: { char: string; line: number }[] = [];
  const pairs: Record<string, string> = { ")": "(", "]": "[", "}": "{" };
  const openers = new Set(["(", "[", "{"]);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    let inSingle = false;
    let inDouble = false;
    let inTemplate = false;
    let escaped = false;

    for (let j = 0; j < line.length; j++) {
      const ch = line[j];
      if (escaped) {
        escaped = false;
        continue;
      }
      if (ch === "\\") {
        escaped = true;
        continue;
      }
      if (!inDouble && !inTemplate && ch === "'") {
        inSingle = !inSingle;
        continue;
      }
      if (!inSingle && !inTemplate && ch === '"') {
        inDouble = !inDouble;
        continue;
      }
      if (!inSingle && !inDouble && ch === "`") {
        inTemplate = !inTemplate;
        continue;
      }
      if (inSingle || inDouble || inTemplate) continue;

      // Stop scanning at line comments
      if (ch === "#" || (ch === "/" && line[j + 1] === "/")) break;

      if (openers.has(ch)) {
        stack.push({ char: ch, line: i + 1 });
      } else if (pairs[ch]) {
        const top = stack[stack.length - 1];
        if (!top || top.char !== pairs[ch]) {
          return i + 1;
        }
        stack.pop();
      }
    }
  }

  return stack.length > 0 ? stack[stack.length - 1].line : null;
}

function findIssues(ctx: AnalysisContext): ReviewIssue[] {
  const { code, lines, language, focusAreas, strictness } = ctx;
  const issues: ReviewIssue[] = [];
  const isPython = language === "Python";
  const isJsLike = language === "JavaScript" || language === "TypeScript";

  // ==================== 1. BUGS ====================
  if (focusAreas.has("Bugs")) {
    // Unbalanced brackets
    const unbalancedLine = checkBalancedDelimiters(lines);
    if (unbalancedLine !== null) {
      issues.push({
        severity: "Critical",
        category: "Bugs",
        lineNumbers: `Line ${unbalancedLine}`,
        title: "Unbalanced bracket, parenthesis, or brace",
        explanation: adaptTone(
          strictness,
          "There looks to be an opening or closing bracket that doesn't have a matching pair, which will prevent your code from running.",
          "An unmatched parenthesis, bracket, or brace was detected, which will cause a syntax error at parse time.",
          "Syntax integrity failure: unmatched delimiter on or near this line breaks AST parsing."
        ),
        suggestedFix:
          "Verify every `(`, `[`, and `{` has a corresponding closing symbol in the correct nesting order.",
      });
    }

    // Python mutable default argument
    if (isPython) {
      lines.forEach((line, idx) => {
        if (/def\s+\w+\s*\([^)]*=\s*(\[\s*\]|\{\s*\})/.test(line)) {
          issues.push({
            severity: "High",
            category: "Bugs",
            lineNumbers: `Line ${idx + 1}`,
            title: "Mutable default argument shared across function calls",
            explanation: adaptTone(
              strictness,
              "In Python, setting a list `[]` or dictionary `{}` as a default parameter means Python creates it once and reuses that same container every time the function is called without that argument. Items from earlier calls leak into later calls.",
              "Python evaluates default parameter values once at function definition time. Using `[]` or `{}` as a default causes state to leak across separate calls when the argument is omitted.",
              "Mutable default parameter (`[]`/`{}`) binds a single shared object instance in the function's `__defaults__`, introducing subtle cross-call state corruption."
            ),
            suggestedFix:
              "Use `None` as the default value and initialize a fresh list/dict inside the function body: `if cart is None: cart = []`.",
          });
        }
      });

      // Off-by-one range(len(x) + 1)
      lines.forEach((line, idx) => {
        if (/range\s*\(\s*len\s*\([^)]+\)\s*\+\s*1\s*\)/.test(line)) {
          issues.push({
            severity: "High",
            category: "Bugs",
            lineNumbers: `Line ${idx + 1}`,
            title: "Off-by-one loop bound causes IndexError",
            explanation: adaptTone(
              strictness,
              "Because list indexing starts at 0, looping up to `len(items) + 1` reaches one step past the end of the list and crashes with an `IndexError`.",
              "Adding `+ 1` to `len(...)` inside `range()` causes the loop index to exceed the last valid index (`len - 1`), triggering an `IndexError` at runtime.",
              "Loop upper bound `len(seq) + 1` guarantees an out-of-bounds read (`IndexError`) on the final iteration."
            ),
            suggestedFix:
              "Iterate directly over elements (e.g., `for price in prices:`) or remove `+ 1` so `range(len(prices))` stops at the final element.",
          });
        }
      });

      // Bare except
      lines.forEach((line, idx) => {
        if (/^\s*except\s*:/.test(line)) {
          issues.push({
            severity: "Medium",
            category: "Bugs",
            lineNumbers: `Line ${idx + 1}`,
            title: "Bare `except:` silently catches every error",
            explanation: adaptTone(
              strictness,
              "Writing `except:` without naming an error type catches everything—including typos or program exit signals—hiding real bugs.",
              "A bare `except:` clause swallows `KeyboardInterrupt`, `SystemExit`, and unexpected bugs alike, making failures hard to diagnose.",
              "Bare `except:` violates PEP 8 and catches `BaseException` subclasses indiscriminately, masking faults and impeding observability."
            ),
            suggestedFix:
              "Catch only the specific exception(s) you expect, such as `except (TypeError, ValueError):`.",
          });
        }
      });
    }

    // Division by len(...) or variable without empty/zero guard
    lines.forEach((line, idx) => {
      const lenDivMatch = line.match(/\/\s*len\s*\(\s*(\w+)\s*\)/);
      if (lenDivMatch) {
        const varName = lenDivMatch[1];
        const hasGuard = new RegExp(`if\\s+not\\s+${varName}|len\\(${varName}\\)\\s*==\\s*0`).test(code);
        if (!hasGuard) {
          issues.push({
            severity: "High",
            category: "Bugs",
            lineNumbers: `Line ${idx + 1}`,
            title: `Possible division by zero when \`${varName}\` is empty`,
            explanation: adaptTone(
              strictness,
              `If \`${varName}\` has 0 items, \`len(${varName})\` is 0 and dividing by it will crash your program with a \`ZeroDivisionError\`.`,
              `Dividing by \`len(${varName})\` without checking for an empty collection raises a \`ZeroDivisionError\` when \`${varName}\` is empty.`,
              `Unchecked divisor \`len(${varName}) === 0\` boundary condition causes an unhandled \`ZeroDivisionError\` on empty inputs.`
            ),
            suggestedFix: `Add an early guard before dividing: \`if not ${varName}: return 0\`.`,
          });
        }
      }
    });

    // JS loose equality == / !=
    if (isJsLike) {
      const looseLines: number[] = [];
      lines.forEach((line, idx) => {
        const stripped = line.replace(/\/\/.*$/, "");
        if (/[^=!<>]==[^=]/.test(stripped) || /[^!]!=[^=]/.test(stripped)) {
          looseLines.push(idx + 1);
        }
      });
      if (looseLines.length > 0) {
        issues.push({
          severity: "Medium",
          category: "Bugs",
          lineNumbers: formatLineRef(looseLines),
          title: "Loose equality (`==` / `!=`) can cause unexpected type coercion",
          explanation: adaptTone(
            strictness,
            "In JavaScript, `==` tries to convert values to matching types before comparing them (so `0 == ''` is true), which leads to surprising bugs.",
            "Using `==` or `!=` triggers implicit type coercion in JavaScript, which can produce false positives across strings, numbers, and booleans.",
            "Loose equality operators (`==`/`!=`) perform abstract equality coercion; strict identity (`===`/`!==`) should be enforced everywhere except intentional `null` checks."
          ),
          suggestedFix: "Replace `==` with `===` and `!=` with `!==`.",
        });
      }

      // Assignment inside if condition
      lines.forEach((line, idx) => {
        if (/\bif\s*\([^=!<>\n]*[^=!<>]=[^=][^)\n]*\)/.test(line)) {
          issues.push({
            severity: "High",
            category: "Bugs",
            lineNumbers: `Line ${idx + 1}`,
            title: "Assignment (`=`) used inside an `if` condition",
            explanation:
              "Using a single `=` inside an `if (...)` statement assigns a value instead of comparing two values, which is almost always an accidental typo.",
            suggestedFix: "Use `===` for comparison instead of `=`.",
          });
        }
      });
    }

    // Empty catch blocks in JS/Java/C#
    if (!isPython) {
      lines.forEach((line, idx) => {
        if (/catch\s*\([^)]*\)\s*\{\s*\}/.test(line)) {
          issues.push({
            severity: "Medium",
            category: "Bugs",
            lineNumbers: `Line ${idx + 1}`,
            title: "Empty `catch` block swallows errors silently",
            explanation:
              "Ignoring caught exceptions makes failures invisible during debugging and leaves the application in an uncertain state.",
            suggestedFix:
              "Log the error or return/throw a meaningful failure response.",
          });
        }
      });
    }
  }

  // ==================== 2. SECURITY ====================
  if (focusAreas.has("Security")) {
    // Hardcoded secrets / tokens / passwords
    lines.forEach((line, idx) => {
      if (
        /\b(JWT_SECRET|SECRET_KEY|API_KEY|PRIVATE_KEY|ACCESS_TOKEN|DB_PASSWORD|PASSWORD)\s*=\s*["'`][^"'`]{4,}["'`]/i.test(
          line
        ) &&
        !/process\.env|os\.environ|getenv/i.test(line)
      ) {
        issues.push({
          severity: "Critical",
          category: "Security",
          lineNumbers: `Line ${idx + 1}`,
          title: "Hardcoded secret or credential in source code",
          explanation: adaptTone(
            strictness,
            "Storing passwords or secret keys directly inside your code means anyone who can view your files or GitHub repository can steal them and impersonate users.",
            "Hardcoding secrets in source files exposes credentials in version control and build artifacts, allowing attackers to forge tokens or access protected systems.",
            "Hardcoded cryptographic secret in plaintext source violates CWE-798; anyone with read access to the repository or bundle can forge signatures."
          ),
          suggestedFix: isPython
            ? 'Load secrets from environment variables using `os.environ["SECRET_KEY"]` and fail fast if unset.'
            : 'Read secrets from environment variables (e.g., `process.env.JWT_SECRET`) and verify they exist at startup.',
        });
      }
    });

    // SQL injection via template literals or string concatenation
    lines.forEach((line, idx) => {
      if (
        /\b(SELECT|INSERT|UPDATE|DELETE)\b[\s\S]*(\$\{[^}]+\}|["']\s*\+\s*\w+|\{\w+\}|%\s*\()/i.test(
          line
        )
      ) {
        issues.push({
          severity: "Critical",
          category: "Security",
          lineNumbers: `Line ${idx + 1}`,
          title: "SQL injection vulnerability via string interpolation",
          explanation: adaptTone(
            strictness,
            "Inserting user input directly into an SQL query string lets an attacker type special SQL characters (like `' OR 1=1 --`) to read, modify, or delete your entire database.",
            "Interpolating untrusted input directly into SQL statements allows attackers to manipulate query logic and bypass authentication or exfiltrate records.",
            "Direct string interpolation in SQL execution sinks enables classic SQL Injection (CWE-89), allowing arbitrary query manipulation and data exfiltration."
          ),
          suggestedFix:
            "Use parameterized queries / prepared statements (e.g., `db.query('SELECT ... WHERE username = $1', [username])`).",
        });
      }
    });

    // XSS via HTML interpolation / innerHTML / eval
    lines.forEach((line, idx) => {
      if (
        /(res\.send\s*\(`[^`]*\$\{|innerHTML\s*=|document\.write\s*\(|dangerouslySetInnerHTML)/.test(
          line
        )
      ) {
        issues.push({
          severity: "High",
          category: "Security",
          lineNumbers: `Line ${idx + 1}`,
          title: "Cross-Site Scripting (XSS) risk from unescaped HTML output",
          explanation: adaptTone(
            strictness,
            "Placing user-supplied text straight into HTML without escaping lets someone inject malicious `<script>` tags that run in another user's browser.",
            "Rendering unescaped user input inside an HTML response or DOM sink allows attackers to execute arbitrary JavaScript in visitors' browsers (XSS).",
            "Unsanitized user-controlled input flows into an HTML rendering sink (CWE-79), enabling reflected or stored XSS."
          ),
          suggestedFix:
            "Return JSON (`res.json(...)`), use `textContent` instead of `innerHTML`, or HTML-escape user values before rendering.",
        });
      }
      if (/\beval\s*\(/.test(line)) {
        issues.push({
          severity: "Critical",
          category: "Security",
          lineNumbers: `Line ${idx + 1}`,
          title: "Dangerous use of `eval()`",
          explanation:
            "`eval()` executes arbitrary strings as code. If any part of the string comes from external input, attackers gain full code execution.",
          suggestedFix:
            "Remove `eval()` and use safe alternatives such as `JSON.parse()` or explicit data lookup maps.",
        });
      }
    });

    // Plaintext password comparison
    lines.forEach((line, idx) => {
      if (/\.password\s*={2,3}\s*\w+|\bpassword\s*={2,3}\s*\w+\.password/.test(line)) {
        issues.push({
          severity: "Critical",
          category: "Security",
          lineNumbers: `Line ${idx + 1}`,
          title: "Plaintext password comparison instead of secure hash verification",
          explanation: adaptTone(
            strictness,
            "Comparing passwords directly with `==` or `===` implies passwords are stored in readable plain text. If the database leaks, every user's password is exposed.",
            "Direct equality checks indicate plaintext password storage and expose authentication to timing attacks and catastrophic breach impact.",
            "Comparing raw password fields violates password-storage best practices (CWE-256) and lacks constant-time hash verification."
          ),
          suggestedFix:
            "Store salted password hashes using `bcrypt` or `argon2` and verify logins with `await bcrypt.compare(password, user.passwordHash)`.",
        });
      }
    });

    // Returning user object directly in res.json({ token, user })
    lines.forEach((line, idx) => {
      if (
        /res\.json\s*\([^)]*\buser\b[^)]*\)/.test(line) &&
        /\bpassword\b/.test(code)
      ) {
        issues.push({
          severity: "High",
          category: "Security",
          lineNumbers: `Line ${idx + 1}`,
          title: "Sensitive user fields exposed in API response",
          explanation:
            "Returning the full `user` object from the database query can leak sensitive fields like `password` or internal flags back to the client.",
          suggestedFix:
            "Explicitly pick only safe public fields to return (e.g., `{ id: user.id, username: user.username, role: user.role }`).",
        });
      }
    });
  }

  // ==================== 3. PERFORMANCE ====================
  if (focusAreas.has("Performance")) {
    // String concatenation in loop
    for (let i = 0; i < lines.length; i++) {
      if (/\b(for|while)\b/.test(lines[i])) {
        const bodySlice = lines.slice(i + 1, Math.min(i + 8, lines.length));
        const concatIdx = bodySlice.findIndex((l) => /\w+\s*\+=\s*.*["'`]/.test(l));
        if (concatIdx !== -1) {
          issues.push({
            severity: "Low",
            category: "Performance",
            lineNumbers: `Line ${i + 1 + concatIdx + 1}`,
            title: "Repeated string concatenation inside a loop",
            explanation: adaptTone(
              strictness,
              "Strings can't be modified in place, so adding to a string with `+=` inside a loop creates a brand-new copy on every single step.",
              "Repeatedly concatenating strings with `+=` inside a loop allocates intermediate strings on each iteration ($O(n^2)$ copying on large inputs).",
              "Loop-scoped immutable string concatenation (`+=`) causes quadratic reallocation overhead as iteration count scales."
            ),
            suggestedFix: isPython
              ? 'Collect lines in a list and combine them once with `"\\n".join(parts)`.'
              : "Push segments into an array and call `.join('')` once after the loop.",
          });
          break;
        }
      }
    }

    // Nested loops O(n^2)
    for (let i = 0; i < lines.length; i++) {
      const outerMatch = lines[i].match(/^(\s*)(for|while)\b/);
      if (outerMatch) {
        const outerIndent = outerMatch[1].length;
        for (let j = i + 1; j < Math.min(i + 15, lines.length); j++) {
          const innerMatch = lines[j].match(/^(\s*)(for|while)\b/);
          if (innerMatch && innerMatch[1].length > outerIndent) {
            issues.push({
              severity: "Medium",
              category: "Performance",
              lineNumbers: `Lines ${i + 1}-${j + 1}`,
              title: "Nested loop creates quadratic $O(n^2)$ time complexity",
              explanation:
                "Running one loop inside another multiplies the work as your data grows, which can noticeably slow down on larger inputs.",
              suggestedFix:
                "If matching or searching items, pre-index one collection in a Set or Map/dictionary for $O(1)$ lookups.",
            });
            i = j;
            break;
          }
        }
      }
    }

    // SELECT *
    lines.forEach((line, idx) => {
      if (/SELECT\s+\*\s+FROM/i.test(line)) {
        issues.push({
          severity: "Low",
          category: "Performance",
          lineNumbers: `Line ${idx + 1}`,
          title: "`SELECT *` fetches unnecessary columns",
          explanation:
            "Querying all columns transfers extra data over the network and can break callers if table columns change.",
          suggestedFix: "List only the specific columns you need in the `SELECT` clause.",
        });
      }
    });
  }

  // ==================== 4. READABILITY AND STYLE ====================
  if (focusAreas.has("Readability and Style")) {
    // Long lines (> 100 chars)
    const longLines: number[] = [];
    lines.forEach((line, idx) => {
      if (line.length > 105) longLines.push(idx + 1);
    });
    if (longLines.length > 0 && (strictness !== "friendly" || longLines.length >= 2)) {
      issues.push({
        severity: "Low",
        category: "Readability and Style",
        lineNumbers: formatLineRef(longLines),
        title: "Long lines reduce readability",
        explanation:
          "Lines exceeding ~100 characters require horizontal scrolling and are harder to scan during reviews.",
        suggestedFix:
          "Break long expressions, SQL queries, or function arguments across multiple lines.",
      });
    }

    // var instead of const/let in JS/TS
    if (isJsLike) {
      const varLines: number[] = [];
      lines.forEach((line, idx) => {
        if (/^\s*var\s+/.test(line)) varLines.push(idx + 1);
      });
      if (varLines.length > 0) {
        issues.push({
          severity: "Low",
          category: "Readability and Style",
          lineNumbers: formatLineRef(varLines),
          title: "Legacy `var` declaration used instead of `const` or `let`",
          explanation:
            "`var` has function scope and hoisting quirks that can cause accidental variable overwrites.",
          suggestedFix:
            "Use `const` by default, and `let` only when a variable needs to be reassigned.",
        });
      }
    }

    // Deep nesting (>= 16 spaces or >= 4 tabs)
    const deepLines: number[] = [];
    lines.forEach((line, idx) => {
      if (/^( {16,}|\t{4,})\S/.test(line)) deepLines.push(idx + 1);
    });
    if (deepLines.length > 0 && strictness !== "friendly") {
      issues.push({
        severity: "Low",
        category: "Readability and Style",
        lineNumbers: formatLineRef(deepLines),
        title: "Deeply nested control flow",
        explanation:
          "Deeply indented blocks force readers to keep many conditions in mind at once.",
        suggestedFix:
          "Use early returns (guard clauses) or extract inner logic into a helper function.",
      });
    }
  }

  // ==================== 5. BEST PRACTICES ====================
  if (focusAreas.has("Best Practices")) {
    // Python open() without with
    if (isPython) {
      lines.forEach((line, idx) => {
        if (/\bopen\s*\(/.test(line) && !/^\s*with\s+/.test(line)) {
          issues.push({
            severity: "Medium",
            category: "Best Practices",
            lineNumbers: `Line ${idx + 1}`,
            title: "File opened without a `with` context manager",
            explanation: adaptTone(
              strictness,
              "Opening a file without `with` means it may stay open (or fail to save buffered writes) if an error happens before `file.close()`.",
              "Opening files without a `with` block risks leaking file descriptors and skipping flushes if an exception occurs.",
              "Unmanaged file handle: missing context manager (`with open(...)`) prevents deterministic `close()` on exception paths."
            ),
            suggestedFix:
              'Wrap file access in `with open("receipt.txt", "w", encoding="utf-8") as file:` so Python closes it automatically.',
          });
        }
      });
    }

    // JS async Express routes missing try/catch or input validation
    if (isJsLike) {
      lines.forEach((line, idx) => {
        if (/router\.(get|post|put|patch|delete)\s*\([^,]+,\s*async\s*\(/.test(line)) {
          const routeSlice = lines.slice(idx, Math.min(idx + 18, lines.length)).join("\n");
          if (!/\btry\s*\{/.test(routeSlice)) {
            issues.push({
              severity: "Medium",
              category: "Best Practices",
              lineNumbers: `Line ${idx + 1}`,
              title: "Async route handler lacks error handling (`try/catch`)",
              explanation:
                "If a database call inside an `async` route fails in Express 4, an unhandled promise rejection can hang the request or crash the process.",
              suggestedFix:
                "Wrap async route logic in a `try { ... } catch (err) { next(err); }` block or return a `500` error response.",
            });
          }
        }
      });

      lines.forEach((line, idx) => {
        if (/req\.(body|query|params)\b/.test(line) && !/if\s*\(\s*!/.test(lines.slice(idx, idx + 4).join("\n"))) {
          issues.push({
            severity: "Medium",
            category: "Best Practices",
            lineNumbers: `Line ${idx + 1}`,
            title: "Missing input validation on request data",
            explanation:
              "Using `req.body` or `req.query` directly without checking that required strings exist can cause unexpected errors or `undefined` values downstream.",
            suggestedFix:
              "Validate that required fields are non-empty strings (e.g., `if (typeof username !== 'string' || !username.trim()) return res.status(400)...`).",
          });
        }
      });

      // JWT missing expiration
      lines.forEach((line, idx) => {
        if (/jwt\.sign\s*\(/.test(line) && !/expiresIn/.test(line)) {
          issues.push({
            severity: "Medium",
            category: "Best Practices",
            lineNumbers: `Line ${idx + 1}`,
            title: "JWT signed without an expiration (`expiresIn`)",
            explanation:
              "Tokens without an expiration live forever if intercepted, increasing long-term risk.",
            suggestedFix:
              "Pass `{ expiresIn: '1h' }` (or your desired session lifetime) as the third argument to `jwt.sign()`.",
          });
        }
      });
    }
  }

  // ==================== 6. TESTING ====================
  if (focusAreas.has("Testing")) {
    const hasTests = /\b(def test_|assert\s+|describe\s*\(|it\s*\(|test\s*\(|expect\s*\(|@Test)\b/.test(
      code
    );
    if (!hasTests && lines.length >= 6) {
      issues.push({
        severity: strictness === "strict" ? "Medium" : "Low",
        category: "Testing",
        lineNumbers: "",
        title: "No automated unit or integration tests included",
        explanation: adaptTone(
          strictness,
          "There are no automated test checks accompanying this code yet, so it's easy for future edits to accidentally break edge cases.",
          "The snippet has no automated assertions or test cases verifying normal behavior and edge conditions (empty inputs, invalid types, or error paths).",
          "Zero test coverage detected: critical paths and boundary conditions lack deterministic assertions and regression protection."
        ),
        suggestedFix: isPython
          ? "Add `pytest` unit tests covering valid inputs, empty lists (`[]`), negative values, and error cases."
          : "Add unit/integration tests (e.g., with Vitest or Jest) asserting valid flows, missing inputs (`400`), and unauthorized access (`401`).",
      });
    }
  }

  return issues;
}

/**
 * Produces a clean, best-effort improved version of the submitted code
 * addressing detected mechanical/structural issues.
 */
function generateImprovedCode(
  code: string,
  language: string,
  issues: ReviewIssue[]
): string {
  const isPython = language === "Python";
  const isJsLike = language === "JavaScript" || language === "TypeScript";
  let updated = code;

  if (isPython) {
    // Fix mutable default [] or {}
    updated = updated.replace(
      /def\s+(\w+)\s*\(([^)]*?)\b(\w+)\s*=\s*\[\s*\]\s*\):/g,
      (_m, fn, before, param) =>
        `def ${fn}(${before}${param}=None):\n    if ${param} is None:\n        ${param} = []`
    );
    updated = updated.replace(
      /def\s+(\w+)\s*\(([^)]*?)\b(\w+)\s*=\s*\{\s*\}\s*\):/g,
      (_m, fn, before, param) =>
        `def ${fn}(${before}${param}=None):\n    if ${param} is None:\n        ${param} = {}`
    );
    // Fix range(len(x) + 1) -> range(len(x))
    updated = updated.replace(
      /range\s*\(\s*len\s*\(([^)]+)\)\s*\+\s*1\s*\)/g,
      "range(len($1))"
    );
    // Guard division by len(x) when unguarded
    updated = updated.replace(
      /^(\s*)return\s+total\s*\/\s*len\s*\(\s*(\w+)\s*\)/gm,
      "$1if not $2:\n$1    return 0.0\n$1return total / len($2)"
    );
    // Bare except -> except Exception:
    updated = updated.replace(/^(\s*)except\s*:/gm, "$1except (TypeError, ValueError):");
    // Wrap simple file = open(...) in with open(...) when applicable
    updated = updated.replace(
      /^(\s*)(\w+)\s*=\s*open\(([^)]+)\)\s*\n((?:[\s\S]*?))\1\2\.write\(([^)]+)\)/gm,
      "$1with open($3, encoding=\"utf-8\") as $2:\n$4$1    $2.write($5)"
    );
  }

  if (isJsLike) {
    // Replace hardcoded secrets with process.env
    updated = updated.replace(
      /const\s+(JWT_SECRET|SECRET_KEY|API_KEY)\s*=\s*["'`][^"'`]+["'`]\s*;/g,
      'const $1 = process.env.$1;\nif (!$1) {\n  throw new Error("Missing required environment variable: $1");\n}'
    );
    // Replace var with let
    updated = updated.replace(/^(\s*)var\s+/gm, "$1let ");
    // Replace loose == and != with === and !== (skipping >= <= === !==)
    updated = updated.replace(/([^=!<>])==([^=])/g, "$1===$2");
    updated = updated.replace(/([^!])!=([^=])/g, "$1!==$2");
    // Add expiresIn to jwt.sign if missing
    updated = updated.replace(
      /jwt\.sign\s*\(\s*(\{[^}]+\})\s*,\s*(\w+)\s*\)/g,
      'jwt.sign($1, $2, { expiresIn: "1h" })'
    );
  }

  // If no automated transform changed the text but issues exist, add a helpful header note
  if (updated === code && issues.length > 0) {
    const commentPrefix = isPython ? "#" : language === "SQL" ? "--" : "//";
    const summaryTitles = issues
      .slice(0, 3)
      .map((item) => `${commentPrefix} - [${item.severity}] ${item.title}`)
      .join("\n");
    updated = `${commentPrefix} Recommended manual updates:\n${summaryTitles}\n\n${code}`;
  }

  return updated;
}

function buildStrengths(ctx: AnalysisContext, issues: ReviewIssue[]): string[] {
  const { code, lines, language } = ctx;
  const strengths: string[] = [];

  if (/\b(def |function |const \w+ = |=>)/.test(code)) {
    strengths.push(
      `Breaks logic into focused ${language === "Python" ? "functions" : "functions/handlers"} that are easy to follow.`
    );
  }

  if (lines.length <= 60) {
    strengths.push(
      "Keeps the module concise and readable without unnecessary boilerplate."
    );
  }

  if (/\b(try\b|if\b|status\(40\d\)|return\b)/.test(code)) {
    strengths.push(
      "Includes explicit conditional checks or return paths to handle edge cases."
    );
  }

  if (issues.filter((i) => i.severity === "Critical").length === 0) {
    strengths.push(
      "No critical static security or syntax hazards were triggered by the checked rules."
    );
  }

  if (strengths.length < 2) {
    strengths.push(
      "Uses consistent indentation and clear identifier naming throughout the snippet."
    );
  }

  return strengths.slice(0, 4);
}

function buildNextSteps(issues: ReviewIssue[]): string[] {
  if (issues.length === 0) {
    return [
      "Run your existing test suite to confirm all runtime behaviors.",
      "Add boundary tests for empty, null, or unexpected inputs if not already covered.",
    ];
  }

  const ordered = [...issues].sort(
    (a, b) => SEVERITY_WEIGHT[b.severity] - SEVERITY_WEIGHT[a.severity]
  );

  const steps = ordered.slice(0, 5).map((issue) => {
    const loc = issue.lineNumbers ? ` (${issue.lineNumbers})` : "";
    return `[${issue.severity}] ${issue.title}${loc} — ${issue.suggestedFix}`;
  });

  if (!issues.some((i) => i.category === "Testing")) {
    steps.push("Write automated tests covering the fixed paths and boundary cases.");
  }

  return steps.slice(0, 5);
}

/**
 * Runs deterministic, offline client-side code analysis with zero external API dependencies.
 */
export function analyzeCodeLocally(req: CodeReviewRequest): CodeReviewResult {
  const code = req.code;
  const lines = code.split(/\r?\n/);
  const detectedLanguage = detectLanguage(code, req.language, req.filename);

  const ctx: AnalysisContext = {
    code,
    lines,
    language: detectedLanguage,
    focusAreas: new Set<FocusArea>(req.focusAreas),
    strictness: req.strictness,
    filename: req.filename,
  };

  const issues = findIssues(ctx);

  // Compute deterministic 1–10 quality score
  const penalty = issues.reduce(
    (sum, issue) => sum + SEVERITY_WEIGHT[issue.severity],
    0
  );
  const overallScore = Math.max(1, Math.min(10, Math.round(10 - penalty)));

  const criticalOrHigh = issues.filter(
    (i) => i.severity === "Critical" || i.severity === "High"
  ).length;

  let summary: string;
  if (issues.length === 0) {
    summary = `Local static analysis of this ${detectedLanguage} snippet found no issues across the selected focus areas. The code is cleanly structured and ready for testing.`;
  } else if (criticalOrHigh > 0) {
    summary = `This ${detectedLanguage} code has ${issues.length} finding${issues.length === 1 ? "" : "s"}, including ${criticalOrHigh} high-priority or critical issue${criticalOrHigh === 1 ? "" : "s"} that should be fixed before use. Review the flagged lines below and apply the suggested updates.`;
  } else {
    summary = `This ${detectedLanguage} code is generally solid with ${issues.length} medium or low-priority improvement${issues.length === 1 ? "" : "s"} identified. Addressing these items will make the code safer, cleaner, and easier to maintain.`;
  }

  const improvedCode = generateImprovedCode(code, detectedLanguage, issues);
  const strengths = buildStrengths(ctx, issues);
  const nextSteps = buildNextSteps(issues);

  return {
    overallScore,
    detectedLanguage,
    summary,
    issues,
    improvedCode,
    strengths,
    nextSteps,
  };
}
