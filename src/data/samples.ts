import type { FocusArea, ReviewStrictness } from "../types/review";

export interface SampleSnippet {
  id: string;
  label: string;
  subtitle: string;
  language: string;
  filename: string;
  code: string;
}

export const SUPPORTED_LANGUAGES: string[] = [
  "Auto-detect",
  "Python",
  "JavaScript",
  "TypeScript",
  "Java",
  "C++",
  "C",
  "C#",
  "Go",
  "Ruby",
  "PHP",
  "HTML",
  "CSS",
  "SQL",
  "Rust",
  "Swift",
  "Kotlin",
  "Shell / Bash",
];

export const ALL_FOCUS_AREAS: { id: FocusArea; description: string }[] = [
  { id: "Bugs", description: "Logic errors, crashes, and edge cases" },
  { id: "Security", description: "Injection, secrets, and unsafe data handling" },
  { id: "Performance", description: "Slow loops, memory waste, and bottlenecks" },
  { id: "Readability and Style", description: "Naming, clarity, and formatting" },
  { id: "Best Practices", description: "Idioms, error handling, and structure" },
  { id: "Testing", description: "Edge-case coverage and testability" },
];

export const STRICTNESS_OPTIONS: {
  id: ReviewStrictness;
  label: string;
  hint: string;
}[] = [
  {
    id: "friendly",
    label: "Friendly",
    hint: "Beginner-friendly explanations and gentle guidance",
  },
  {
    id: "standard",
    label: "Standard",
    hint: "Balanced, practical peer-review feedback",
  },
  {
    id: "strict",
    label: "Strict",
    hint: "Senior-engineer audit for edge cases and production rigor",
  },
];

export const ACCEPTED_FILE_EXTENSIONS =
  ".py,.js,.jsx,.ts,.tsx,.java,.cpp,.cc,.cxx,.c,.h,.hpp,.cs,.go,.rb,.php,.html,.htm,.css,.scss,.sql,.rs,.swift,.kt,.sh,.bash,.json,.yaml,.yml,.txt";

export const SAMPLE_SNIPPETS: SampleSnippet[] = [
  {
    id: "buggy-python",
    label: "Buggy Python",
    subtitle: "Order total & average calculator",
    language: "Python",
    filename: "order_summary.py",
    code: `def add_item(item, cart=[]):
    cart.append(item)
    return cart

def calculate_average_price(prices):
    total = 0
    for i in range(len(prices) + 1):
        total += prices[i]
    return total / len(prices)

def apply_discount(price, discount_percent):
    try:
        discounted = price - (price * discount_percent / 100)
        if discounted < 0:
            discounted = 0
        return round(discounted, 2)
    except:
        return price

def export_receipt(customer_name, items):
    file = open("receipt.txt", "w")
    receipt_text = ""
    for item in items:
        receipt_text += item["name"] + ": $" + str(item["price"]) + "\\n"
    file.write("Customer: " + customer_name + "\\n" + receipt_text)

cart_a = add_item({"name": "Notebook", "price": 12.5})
cart_b = add_item({"name": "Pen", "price": 2.5})
print("Average:", calculate_average_price([]))`,
  },
  {
    id: "insecure-javascript",
    label: "Insecure JavaScript",
    subtitle: "User login & profile search endpoint",
    language: "JavaScript",
    filename: "auth_handler.js",
    code: `const express = require("express");
const jwt = require("jsonwebtoken");
const router = express.Router();

const JWT_SECRET = "super-secret-dev-key-1234";

router.post("/login", async (req, res) => {
  const { username, password } = req.body;

  // Query user directly using template string
  const sql = \`SELECT id, username, password, role FROM users WHERE username = '\${username}'\`;
  const user = await db.query(sql);

  if (user && user.password == password) {
    const token = jwt.sign({ id: user.id, role: user.role }, JWT_SECRET);
    return res.json({ token, user });
  }

  return res.status(401).json({ error: "Invalid credentials" });
});

router.get("/search", async (req, res) => {
  const term = req.query.q;
  const results = await db.query(\`SELECT name, bio FROM users WHERE name LIKE '%\${term}%'\`);

  // Render greeting directly into HTML
  res.send(\`<h1>Results for: \${term}</h1><pre>\${JSON.stringify(results)}</pre>\`);
});

module.exports = router;`,
  },
];
