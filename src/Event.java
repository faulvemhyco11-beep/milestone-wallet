import java.time.LocalDate;
import java.time.temporal.ChronoUnit;

/** A spending event such as Christmas, a birthday, a trip, or an emergency fund. */
public class Event {
    private static int counter = 0;
    private final int id;
    private final String name, type;
    private final double target;
    private final LocalDate date;
    private double saved;

    public Event(String name, String type, double target, LocalDate date) {
        this(++counter, name, type, target, date, 0);
    }

    public Event(int id, String name, String type, double target, LocalDate date, double saved) {
        this.id = id;
        counter = Math.max(counter, id);
        this.name = clean(name);
        this.type = clean(type);
        this.target = target;
        this.date = date;
        this.saved = saved;
    }

    private static String clean(String s) { return s == null ? "" : s.trim().replace("|", " ").replace("\n", " "); }

    public void addSavings(double amount) { saved += amount; }
    public int getId() { return id; }
    public String getName() { return name; }
    public String getType() { return type; }
    public double getTarget() { return target; }
    public LocalDate getDate() { return date; }
    public double getSaved() { return saved; }

    /** spent = total of expenses tagged to this event (calculated by Wallet). */
    public String toJson(double spent) {
        Milestone m = new Milestone(name, saved, target);
        long days = ChronoUnit.DAYS.between(LocalDate.now(), date);
        return "{\"id\":" + id + ",\"name\":\"" + Transaction.esc(name) + "\",\"type\":\"" + Transaction.esc(type)
            + "\",\"target\":" + target + ",\"date\":\"" + date + "\",\"saved\":" + saved + ",\"spent\":" + spent
            + ",\"percent\":" + Math.round(m.percent()) + ",\"reached\":" + m.isReached() + ",\"daysLeft\":" + days + "}";
    }
}
