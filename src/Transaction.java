import java.time.LocalDate;

/** Abstract base class: Income and Expense inherit from it (Inheritance + Polymorphism). */
public abstract class Transaction {
    private static int counter = 0;
    private final int id;
    private double amount;
    private String category, note;
    private final LocalDate date;
    private int pocketEntryId;  // 0 = paid from the main wallet
    private int eventId;  // 0 = not tagged to any event

    protected Transaction(double amount, String category, String note, LocalDate date) {
        this.id = ++counter;
        this.amount = amount;
        this.category = category;
        this.note = note;
        this.date = date;
    }

    public abstract String getType();

    public int getId() { return id; }
    public double getAmount() { return amount; }
    public String getCategory() { return category; }
    public String getNote() { return note; }
    public LocalDate getDate() { return date; }

    public void update(double amount, String category, String note) {
        this.amount = amount;
        this.category = category;
        this.note = note;
    }
    public int getEventId() { return eventId; }
    public int getPocketEntryId() { return pocketEntryId; }
    public void setPocketEntryId(int id) { this.pocketEntryId = id; }
    public void setEventId(int eventId) { this.eventId = eventId; }

    public static String esc(String s) {
        return s.replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", " ");
    }

    public String toJson() {
        return "{\"id\":" + id + ",\"type\":\"" + getType() + "\",\"amount\":" + amount
            + ",\"category\":\"" + esc(category) + "\",\"note\":\"" + esc(note)
            + "\",\"date\":\"" + date + "\",\"eventId\":" + eventId + ",\"fromPocket\":" + (pocketEntryId != 0) + "}";
    }
}
