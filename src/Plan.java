import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.*;

/**
 * A savings plan from a start date to an end date. You deposit money over time and withdraw it
 * when a planned event (Christmas, birthday...) arrives. The goal is the money you want to
 * still have left at the end date.
 */
public class Plan {
    private static int counter = 0;
    private final int id;
    private final String name;
    private final LocalDate start, end;
    private final double target;
    private final List<PocketEntry> entries = new ArrayList<>();   // deposits and withdrawals
    private final List<PlanItem> items = new ArrayList<>();        // planned events

    public Plan(String name, LocalDate start, LocalDate end, double target) {
        this(++counter, name, start, end, target);
    }

    public Plan(int id, String name, LocalDate start, LocalDate end, double target) {
        this.id = id;
        counter = Math.max(counter, id);
        this.name = name == null ? "" : name.trim().replace("|", " ").replace("\n", " ");
        this.start = start;
        this.end = end;
        this.target = target;
    }

    public int getId() { return id; }
    public String getName() { return name; }
    public LocalDate getStart() { return start; }
    public LocalDate getEnd() { return end; }
    public double getTarget() { return target; }
    public List<PocketEntry> getEntries() { return entries; }
    public List<PlanItem> getItems() { return items; }
    public void addEntry(PocketEntry e) { entries.add(e); }
    public void addItem(PlanItem i) { items.add(i); }
    public void removeItem(int itemId) { items.removeIf(i -> i.getId() == itemId); }

    public PlanItem findItem(int itemId) {
        return items.stream().filter(i -> i.getId() == itemId).findFirst()
            .orElseThrow(() -> new IllegalArgumentException("Planned event not found"));
    }

    /** Money sitting in the plan right now (undone entries are ignored). */
    public double balance() {
        return entries.stream().filter(x -> !x.isUndone()).mapToDouble(PocketEntry::signed).sum();
    }
    public double deposited() {
        return entries.stream().filter(x -> !x.isUndone() && x.getKind().equals("deposit"))
            .mapToDouble(PocketEntry::getAmount).sum();
    }
    public double withdrawnTotal() {
        return entries.stream().filter(x -> !x.isUndone() && x.getKind().equals("withdraw"))
            .mapToDouble(PocketEntry::getAmount).sum();
    }
    /** A withdrawal stores the planned event's id in linkId. */
    public double withdrawnFor(int itemId) {
        return entries.stream().filter(x -> !x.isUndone() && x.getKind().equals("withdraw") && x.getLinkId() == itemId)
            .mapToDouble(PocketEntry::getAmount).sum();
    }
    public boolean isDone(int itemId) {
        return entries.stream().anyMatch(x -> !x.isUndone() && x.getKind().equals("withdraw") && x.getLinkId() == itemId);
    }
    public PocketEntry latest() {
        for (int i = entries.size() - 1; i >= 0; i--)
            if (!entries.get(i).isUndone()) return entries.get(i);
        return null;
    }

    /** Total you must deposit: the goal plus the cost of every planned event. */
    public double requiredTotal() {
        double sum = target;
        for (PlanItem i : items) sum += isDone(i.getId()) ? withdrawnFor(i.getId()) : i.getAmount();
        return sum;
    }

    public String toJson(String entriesJson) {
        LocalDate today = LocalDate.now();
        double dep = deposited(), req = requiredTotal(), need = Math.max(0, req - dep);
        long daysLeft = ChronoUnit.DAYS.between(today, end);
        long total = Math.max(1, ChronoUnit.DAYS.between(start, end));
        long elapsed = Math.max(0, Math.min(total, ChronoUnit.DAYS.between(start, today)));
        double expected = req * elapsed / total;   // how much should be saved by today (straight line)
        String status = need <= 0.001 ? "done" : dep + 0.5 >= expected ? "ontrack" : "behind";
        double perWeek = daysLeft > 0 ? need / Math.ceil(daysLeft / 7.0) : need;

        List<PlanItem> sorted = new ArrayList<>(items);
        sorted.sort(Comparator.comparing(PlanItem::getDate));
        StringBuilder it = new StringBuilder();
        for (PlanItem x : sorted)
            it.append(it.length() > 0 ? "," : "").append(
                x.toJson(isDone(x.getId()), withdrawnFor(x.getId()), ChronoUnit.DAYS.between(today, x.getDate())));

        return "{\"id\":" + id + ",\"name\":\"" + Transaction.esc(name) + "\",\"start\":\"" + start + "\",\"end\":\"" + end
            + "\",\"target\":" + target + ",\"balance\":" + balance() + ",\"deposited\":" + dep
            + ",\"withdrawn\":" + withdrawnTotal() + ",\"required\":" + req + ",\"need\":" + need
            + ",\"perWeek\":" + perWeek + ",\"behindBy\":" + Math.max(0, expected - dep)
            + ",\"percent\":" + Math.round(Math.min(100, req > 0 ? dep / req * 100 : 0))
            + ",\"status\":\"" + status + "\",\"daysLeft\":" + daysLeft
            + ",\"items\":[" + it + "],\"entries\":[" + entriesJson + "]}";
    }
}
