import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.*;

/** An event (Christmas, trip, emergency fund...) that works as a money pocket with its own history. */
public class Event {
    private static int counter = 0;
    private final int id;
    private final String name, type;
    private final double target;
    private final LocalDate date;
    private final List<PocketEntry> entries = new ArrayList<>();

    public Event(String name, String type, double target, LocalDate date) {
        this(++counter, name, type, target, date);
    }

    public Event(int id, String name, String type, double target, LocalDate date) {
        this.id = id;
        counter = Math.max(counter, id);
        this.name = clean(name);
        this.type = clean(type);
        this.target = target;
        this.date = date;
    }

    private static String clean(String s) { return s == null ? "" : s.trim().replace("|", " ").replace("\n", " "); }

    public void addEntry(PocketEntry e) { entries.add(e); }
    public List<PocketEntry> getEntries() { return entries; }
    public int getId() { return id; }
    public String getName() { return name; }
    public String getType() { return type; }
    public double getTarget() { return target; }
    public LocalDate getDate() { return date; }

    /** Money sitting in the pocket right now (undone entries are ignored). */
    public double balance() {
        return entries.stream().filter(x -> !x.isUndone()).mapToDouble(PocketEntry::signed).sum();
    }
    public double spentFromPocket() {
        return entries.stream().filter(x -> !x.isUndone() && x.getKind().equals("spend"))
            .mapToDouble(PocketEntry::getAmount).sum();
    }
    /** Money put into the pocket, whether it is still there or already spent. */
    public double funded() { return balance() + spentFromPocket(); }

    /** The newest entry that is not undone, or null. */
    public PocketEntry latest() {
        for (int i = entries.size() - 1; i >= 0; i--)
            if (!entries.get(i).isUndone()) return entries.get(i);
        return null;
    }

    /** spent = all expenses tagged to this event; entriesJson is built by Wallet. */
    public String toJson(double spent, String entriesJson) {
        Milestone m = new Milestone(name, funded(), target);
        long days = ChronoUnit.DAYS.between(LocalDate.now(), date);
        return "{\"id\":" + id + ",\"name\":\"" + Transaction.esc(name) + "\",\"type\":\"" + Transaction.esc(type)
            + "\",\"target\":" + target + ",\"date\":\"" + date + "\",\"balance\":" + balance()
            + ",\"funded\":" + funded() + ",\"spent\":" + spent + ",\"percent\":" + Math.round(m.percent())
            + ",\"reached\":" + m.isReached() + ",\"daysLeft\":" + days + ",\"entries\":[" + entriesJson + "]}";
    }
}
