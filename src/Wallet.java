import java.io.IOException;
import java.nio.file.*;
import java.time.*;
import java.util.*;

/** Holds all transactions, the monthly budget, and builds milestones. Saves to data.csv. */
public class Wallet {
    private final List<Transaction> list = new ArrayList<>();
    private final Path file;
    private double budget = 20000;

    public Wallet(Path file) { this.file = file; load(); }

    public synchronized void add(Transaction t) { list.add(t); save(); }
    public synchronized void remove(int id) { list.removeIf(t -> t.getId() == id); save(); }
    public synchronized void setBudget(double b) {
        if (b <= 0) throw new IllegalArgumentException("Budget must be more than 0");
        budget = b; save();
    }

    private double total(String type, boolean thisMonthOnly) {
        YearMonth now = YearMonth.now();
        return list.stream()
            .filter(t -> t.getType().equals(type) && (!thisMonthOnly || YearMonth.from(t.getDate()).equals(now)))
            .mapToDouble(Transaction::getAmount).sum();
    }

    public synchronized String toJson() {
        double inc = total("income", false), exp = total("expense", false), spent = total("expense", true);
        double balance = inc - exp;
        StringBuilder b = new StringBuilder("{\"balance\":" + balance + ",\"income\":" + inc + ",\"expense\":" + exp
            + ",\"spent\":" + spent + ",\"budget\":" + budget + ",\"budgetMilestones\":[");
        int[] pcts = {50, 75, 100};
        for (int i = 0; i < pcts.length; i++)
            b.append(i > 0 ? "," : "").append(new Milestone(pcts[i] + "% of budget used", spent, budget * pcts[i] / 100).toJson());
        b.append("],\"savingsMilestones\":[");
        double[] goals = {1000, 5000, 10000, 50000};
        for (int i = 0; i < goals.length; i++)
            b.append(i > 0 ? "," : "").append(new Milestone("Savings goal", Math.max(balance, 0), goals[i]).toJson());
        Map<String, Double> cats = new TreeMap<>();
        YearMonth now = YearMonth.now();
        for (Transaction t : list)
            if (t.getType().equals("expense") && YearMonth.from(t.getDate()).equals(now))
                cats.merge(t.getCategory(), t.getAmount(), Double::sum);
        b.append("],\"categories\":[");
        int k = 0;
        for (Map.Entry<String, Double> e : cats.entrySet())
            b.append(k++ > 0 ? "," : "").append("{\"name\":\"" + Transaction.esc(e.getKey()) + "\",\"total\":" + e.getValue() + "}");
        b.append("],\"transactions\":[");
        for (int i = list.size() - 1; i >= 0; i--)
            b.append(list.get(i).toJson()).append(i > 0 ? "," : "");
        return b.append("]}").toString();
    }

    private void save() {
        List<String> lines = new ArrayList<>();
        lines.add("budget|" + budget);
        for (Transaction t : list)
            lines.add(t.getType() + "|" + t.getAmount() + "|" + t.getCategory() + "|"
                + t.getNote().replace("|", " ").replace("\n", " ") + "|" + t.getDate());
        try { Files.write(file, lines); } catch (IOException e) { System.out.println("Could not save: " + e.getMessage()); }
    }

    private void load() {
        if (!Files.exists(file)) return;
        try {
            for (String line : Files.readAllLines(file)) {
                String[] p = line.split("\\|", -1);
                if (p[0].equals("budget")) budget = Double.parseDouble(p[1]);
                else if (p.length == 5) {
                    double a = Double.parseDouble(p[1]);
                    LocalDate d = LocalDate.parse(p[4]);
                    list.add(p[0].equals("income") ? new Income(a, p[2], p[3], d) : new Expense(a, p[2], p[3], d));
                }
            }
        } catch (Exception e) { System.out.println("Could not read data.csv: " + e.getMessage()); }
    }
}
