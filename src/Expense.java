import java.time.LocalDate;

public class Expense extends Transaction {
    public Expense(double amount, String category, String note, LocalDate date) {
        super(amount, category, note, date);
    }
    @Override public String getType() { return "expense"; }
}
