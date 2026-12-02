import java.time.LocalDate;

/** Abstract base class: Income and Expense inherit from it (Inheritance + Polymorphism). */
public abstract class Transaction {
    private static int counter = 0;
    private final int id;
    private final double amount;
    private final String category, note;
    private final LocalDate date;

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

    public static String esc(String s) {
        return s.replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", " ");
    }

    public String toJson() {
        return "{\"id\":" + id + ",\"type\":\"" + getType() + "\",\"amount\":" + amount
            + ",\"category\":\"" + esc(category) + "\",\"note\":\"" + esc(note)
            + "\",\"date\":\"" + date + "\"}";
    }
}
