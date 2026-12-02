/** A target the user is working toward (or a budget limit being used up). */
public class Milestone {
    private final String name;
    private final double current, target;

    public Milestone(String name, double current, double target) {
        this.name = name;
        this.current = current;
        this.target = target;
    }

    public double percent() { return target <= 0 ? 0 : Math.min(100, current / target * 100); }
    public boolean isReached() { return current >= target; }

    public String toJson() {
        return "{\"name\":\"" + Transaction.esc(name) + "\",\"current\":" + current + ",\"target\":" + target
            + ",\"percent\":" + Math.round(percent()) + ",\"reached\":" + isReached() + "}";
    }
}
