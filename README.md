# Milestone - Spend smart. Save more.
Expense and income tracker with budget milestones.

- Java OOP backend (built-in HttpServer) in `src/`, frontend in `public/`
- Live demo (browser-only, saves data in your browser): https://faulvemhyco11-beep.github.io/milestone-wallet/
- Demo login: demo / milestone123

Run the real Java version locally from this folder:

    javac -encoding UTF-8 -d out src\Main.java src\Wallet.java src\Transaction.java src\Event.java src\PocketEntry.java src\Plan.java src\PlanItem.java src\Income.java src\Expense.java src\Milestone.java src\User.java
    java -cp out Main

Then open http://localhost:8080
