import java.time.LocalDate;

/** An event planned inside a savings plan (Christmas, birthday...) with the amount you expect to spend. */
public class PlanItem {
    private static int counter = 0;
    private final int id;
    private final String name, type;
    private final LocalDate date;
    private final double amount;

    public PlanItem(String name, String type, LocalDate date, double amount) {
        this(++counter, name, type, date, amount);
    }

    public PlanItem(int id, String name, String type, LocalDate date, double amount) {
        this.id = id;
        counter = Math.max(counter, id);
        this.name = clean(name);
        this.type = clean(type);
        this.date = date;
        this.amount = amount;
    }

    private static String clean(String s) { return s == null ? "" : s.trim().replace("|", " ").replace("\n", " "); }

    public int getId() { return id; }
    public String getName() { return name; }
    public String getType() { return type; }
    public LocalDate getDate() { return date; }
    public double getAmount() { return amount; }

    public String toJson(boolean done, double withdrawn, long daysLeft) {
        return "{\"id\":" + id + ",\"name\":\"" + Transaction.esc(name) + "\",\"type\":\"" + Transaction.esc(type)
            + "\",\"date\":\"" + date + "\",\"amount\":" + amount + ",\"done\":" + done
            + ",\"withdrawn\":" + withdrawn + ",\"daysLeft\":" + daysLeft + "}";
    }
}
