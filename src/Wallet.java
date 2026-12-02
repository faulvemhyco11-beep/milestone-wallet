import java.io.IOException;
import java.nio.file.*;
import java.time.*;
import java.util.*;

/** Holds transactions, event pockets, the monthly budget, and builds milestones. Saves to data.csv. */
public class Wallet {
    private final List<Transaction> list = new ArrayList<>();
    private final List<Event> events = new ArrayList<>();
    private final Path file;
    private double budget = 20000;

    public Wallet(Path file) { this.file = file; load(); }

    private static void need(boolean ok, String msg) { if (!ok) throw new IllegalArgumentException(msg); }

    public synchronized void add(Transaction t) {
        if (t.getEventId() != 0) find(t.getEventId());
        list.add(t); save();
    }
    public synchronized void remove(int id) {
        for (Transaction t : list)
            if (t.getId() == id) need(t.getPocketEntryId() == 0, "Paid from a pocket. Undo it in the Events tab.");
        list.removeIf(t -> t.getId() == id); save();
    }
    public synchronized void edit(int id, double amount, String category, String note) {
        need(amount > 0, "Amount must be more than 0");
        for (Transaction t : list) {
            if (t.getId() != id) continue;
            need(t.getPocketEntryId() == 0, "Paid from a pocket. Undo it in the Events tab.");
            double oldA = t.getAmount();
            String oldC = t.getCategory(), oldN = t.getNote();
            t.update(amount, category == null || category.isBlank() ? oldC : category, note == null ? "" : note.trim());
            if (available() < -0.001) {   // the change would leave the wallet below zero
                t.update(oldA, oldC, oldN);
                throw new IllegalArgumentException("That change would make your main balance negative");
            }
            save();
            return;
        }
        throw new IllegalArgumentException("Transaction not found");
    }

    public synchronized void setBudget(double b) {
        need(b > 0, "Budget must be more than 0");
        budget = b; save();
    }

    // ---------- events and pockets ----------
    public synchronized void addEvent(Event e) {
        need(!e.getName().isBlank(), "Event name is required");
        need(e.getTarget() > 0, "Target must be more than 0");
        events.add(e); save();
    }
    public synchronized void removeEvent(int id) {
        events.removeIf(e -> e.getId() == id);   // money in the pocket goes back to the main balance
        for (Transaction t : list) if (t.getEventId() == id) t.setEventId(0);
        save();
    }
    private Event find(int id) {
        return events.stream().filter(e -> e.getId() == id).findFirst()
            .orElseThrow(() -> new IllegalArgumentException("Event not found"));
    }

    private double available() {
        return total("income", false) - total("expense", false) - events.stream().mapToDouble(Event::balance).sum();
    }

    public synchronized void allocate(int id, double a) {
        Event ev = find(id);
        need(a > 0, "Amount must be more than 0");
        need(a <= available() + 0.001, "Not enough money in your main wallet");
        ev.addEntry(new PocketEntry("allocate", a, "", 0)); save();
    }
    public synchronized void giveBack(int id, double a) {
        Event ev = find(id);
        need(a > 0, "Amount must be more than 0");
        need(a <= ev.balance() + 0.001, "Not enough money in this pocket");
        ev.addEntry(new PocketEntry("return", a, "", 0)); save();
    }
    public synchronized void transfer(int from, int to, double a) {
        Event src = find(from), dst = find(to);
        need(src != dst, "Pick a different pocket");
        need(a > 0, "Amount must be more than 0");
        need(a <= src.balance() + 0.001, "Not enough money in this pocket");
        PocketEntry out = new PocketEntry("transfer_out", a, "to " + dst.getName(), 0);
        out.setLinkId(out.getId());
        src.addEntry(out);
        dst.addEntry(new PocketEntry("transfer_in", a, "from " + src.getName(), out.getId()));
        save();
    }
    public synchronized void spend(int id, double a, String category, String note) {
        Event ev = find(id);
        need(a > 0, "Amount must be more than 0");
        need(a <= ev.balance() + 0.001, "Not enough money in this pocket");
        String cat = category == null || category.isBlank() ? "Other" : category;
        String n = note == null ? "" : note.trim();
        PocketEntry en = new PocketEntry("spend", a, n.isEmpty() ? cat : n, 0);
        ev.addEntry(en);
        Transaction t = new Expense(a, cat, n, LocalDate.now());   // a real expense: list + chart
        t.setEventId(id);
        t.setPocketEntryId(en.getId());
        list.add(t); save();
    }

    /** Undo works only on the newest entry of a pocket (a transfer needs its other side to be newest too). */
    public synchronized void undo(int id) {
        Event ev = find(id);
        PocketEntry e = ev.latest();
        need(e != null, "Nothing to undo");
        need(canUndo(ev, e), "Undo the newer activity in the other pocket first");
        if (e.getKind().equals("return"))
            need(available() >= e.getAmount() - 0.001, "Not enough money in your main wallet to undo this");
        if (e.getKind().equals("spend")) list.removeIf(t -> t.getPocketEntryId() == e.getId());
        PocketEntry p = partner(ev, e);
        e.setUndone(true);
        if (p != null) p.setUndone(true);
        save();
    }
    private PocketEntry partner(Event ev, PocketEntry e) {
        if (e.getLinkId() == 0) return null;
        for (Event o : events) {
            PocketEntry l = o.latest();
            if (o != ev && l != null && l.getLinkId() == e.getLinkId()) return l;
        }
        return null;
    }
    private boolean canUndo(Event ev, PocketEntry e) {
        if (e.isUndone() || ev.latest() != e) return false;
        return e.getLinkId() == 0 || partner(ev, e) != null;
    }
    private String entriesJson(Event ev) {
        StringBuilder s = new StringBuilder();
        List<PocketEntry> es = ev.getEntries();
        for (int i = es.size() - 1; i >= 0; i--)
            s.append(s.length() > 0 ? "," : "").append(es.get(i).toJson(canUndo(ev, es.get(i))));
        return s.toString();
    }

    // ---------- totals and JSON ----------
    private double total(String type, boolean thisMonthOnly) {
        YearMonth now = YearMonth.now();
        return list.stream()
            .filter(t -> t.getType().equals(type) && (!thisMonthOnly || YearMonth.from(t.getDate()).equals(now)))
            .mapToDouble(Transaction::getAmount).sum();
    }

    public synchronized String toJson() {
        double inc = total("income", false), exp = total("expense", false), spent = total("expense", true);
        double inPockets = events.stream().mapToDouble(Event::balance).sum();
        double balance = inc - exp - inPockets;
        StringBuilder b = new StringBuilder("{\"balance\":" + balance + ",\"income\":" + inc + ",\"expense\":" + exp
            + ",\"pockets\":" + inPockets + ",\"spent\":" + spent + ",\"budget\":" + budget + ",\"budgetMilestones\":[");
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

        List<Event> sorted = new ArrayList<>(events);
        sorted.sort(Comparator.comparing(Event::getDate));
        b.append("],\"events\":[");
        for (int i = 0; i < sorted.size(); i++) {
            Event ev = sorted.get(i);
            double evSpent = list.stream()
                .filter(t -> t.getType().equals("expense") && t.getEventId() == ev.getId())
                .mapToDouble(Transaction::getAmount).sum();
            b.append(i > 0 ? "," : "").append(ev.toJson(evSpent, entriesJson(ev)));
        }

        b.append("],\"transactions\":[");
        for (int i = list.size() - 1; i >= 0; i--)
            b.append(list.get(i).toJson()).append(i > 0 ? "," : "");
        return b.append("]}").toString();
    }

    // ---------- saving and loading (data.csv) ----------
    private void save() {
        List<String> lines = new ArrayList<>();
        lines.add("budget|" + budget);
        for (Event e : events) {
            lines.add("event|" + e.getId() + "|" + e.getName() + "|" + e.getType() + "|" + e.getTarget() + "|" + e.getDate());
            for (PocketEntry x : e.getEntries())
                lines.add("entry|" + x.getId() + "|" + e.getId() + "|" + x.getKind() + "|" + x.getAmount() + "|"
                    + x.getDate() + "|" + x.getNote() + "|" + x.getLinkId() + "|" + x.isUndone());
        }
        for (Transaction t : list)
            lines.add(t.getType() + "|" + t.getAmount() + "|" + t.getCategory() + "|"
                + t.getNote().replace("|", " ").replace("\n", " ") + "|" + t.getDate() + "|" + t.getEventId()
                + "|" + t.getPocketEntryId());
        try { Files.write(file, lines); } catch (IOException e) { System.out.println("Could not save: " + e.getMessage()); }
    }

    private void load() {
        if (!Files.exists(file)) return;
        try {
            for (String line : Files.readAllLines(file)) {
                String[] p = line.split("\\|", -1);
                if (p[0].equals("budget")) budget = Double.parseDouble(p[1]);
                else if (p[0].equals("event") && (p.length == 6 || p.length == 7)) {
                    Event ev = new Event(Integer.parseInt(p[1]), p[2], p[3], Double.parseDouble(p[4]), LocalDate.parse(p[5]));
                    // older versions stored a single "saved" number: keep it as an allocation
                    if (p.length == 7 && Double.parseDouble(p[6]) > 0)
                        ev.addEntry(new PocketEntry("allocate", Double.parseDouble(p[6]), "", 0));
                    events.add(ev);
                } else if (p[0].equals("entry") && p.length == 9) {
                    int eid = Integer.parseInt(p[2]);
                    PocketEntry x = new PocketEntry(Integer.parseInt(p[1]), p[3], Double.parseDouble(p[4]),
                        LocalDate.parse(p[5]), p[6], Integer.parseInt(p[7]), Boolean.parseBoolean(p[8]));
                    events.stream().filter(e -> e.getId() == eid).findFirst().ifPresent(e -> e.addEntry(x));
                } else if (p.length >= 5 && p.length <= 7) {
                    double a = Double.parseDouble(p[1]);
                    LocalDate d = LocalDate.parse(p[4]);
                    Transaction t = p[0].equals("income") ? new Income(a, p[2], p[3], d) : new Expense(a, p[2], p[3], d);
                    if (p.length >= 6) t.setEventId(Integer.parseInt(p[5]));
                    if (p.length == 7) t.setPocketEntryId(Integer.parseInt(p[6]));
                    list.add(t);
                }
            }
        } catch (Exception e) { System.out.println("Could not read data.csv: " + e.getMessage()); }
    }
}
