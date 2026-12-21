import { Link } from "react-router-dom";
import { ArrowLeft, Trophy, Mail, Star, Grid3X3, Target } from "lucide-react";
import { Button } from "@/components/ui/button";

const Rules = () => {
  return (
    <div className="min-h-screen bg-gradient-hero">
      {/* Decorative elements */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-20 left-10 w-72 h-72 bg-primary/5 rounded-full blur-3xl animate-float" />
        <div className="absolute bottom-20 right-10 w-96 h-96 bg-accent/5 rounded-full blur-3xl animate-float" style={{ animationDelay: '-3s' }} />
      </div>

      <div className="relative container mx-auto px-4 pb-12 pt-4 sm:pt-6 max-w-3xl">
        {/* Back button */}
        <Link to="/">
          <Button variant="ghost" className="mb-8 gap-2">
            <ArrowLeft className="w-4 h-4" />
            Back to boards
          </Button>
        </Link>

        {/* Header */}
        <header className="text-center mb-12 animate-fade-in">
          <div className="flex items-center justify-center gap-3 mb-4">
            <Grid3X3 className="w-8 h-8 text-primary" />
            <h1 className="text-3xl md:text-4xl font-bold text-gradient-gold">
              Rules & Scoring
            </h1>
          </div>
          <p className="text-muted-foreground">
            How to play Prediction Bingo and win
          </p>
        </header>

        {/* Rules content */}
        <div className="space-y-8 animate-fade-in" style={{ animationDelay: '0.1s' }}>
          {/* Predictions scoring */}
          <div className="bg-card border border-border rounded-xl p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center">
                <Star className="w-5 h-5 text-primary" />
              </div>
              <h2 className="text-xl font-semibold">Prediction Points</h2>
            </div>
            <p className="text-muted-foreground leading-relaxed">
              Each correct prediction on your board earns you <span className="text-foreground font-medium">1 point</span>. 
              Fill out all 25 squares with your best predictions for the year ahead.
            </p>
          </div>

          {/* Bingo bonus */}
          <div className="bg-card border border-border rounded-xl p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-success/20 flex items-center justify-center">
                <Grid3X3 className="w-5 h-5 text-success" />
              </div>
              <h2 className="text-xl font-semibold">BINGO Bonus</h2>
            </div>
            <p className="text-muted-foreground leading-relaxed mb-4">
              Get 5 correct predictions in a row (horizontal, vertical, or diagonal) to score a BINGO! 
              Each BINGO earns bonus points that increase with each additional BINGO:
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { bingo: "1st", points: 3 },
                { bingo: "2nd", points: 6 },
                { bingo: "3rd", points: 10 },
                { bingo: "4th", points: 15 },
              ].map((item) => (
                <div key={item.bingo} className="bg-secondary/50 rounded-lg p-3 text-center">
                  <div className="text-sm text-muted-foreground">{item.bingo} BINGO</div>
                  <div className="text-lg font-bold text-primary">+{item.points} pts</div>
                </div>
              ))}
            </div>
            <p className="text-sm text-muted-foreground mt-3">
              Pattern continues: +21, +28, +36...
            </p>
          </div>

          {/* General Strategy */}
          <div className="bg-card border border-border rounded-xl p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center">
                <Target className="w-5 h-5 text-primary" />
              </div>
              <h2 className="text-xl font-semibold">General Strategy</h2>
            </div>
            <p className="text-muted-foreground leading-relaxed mb-4">
              Maximize your BINGO potential by strategically placing predictions based on how many BINGOs each position can contribute to:
            </p>
            <div className="space-y-3">
              <div className="flex items-start gap-3 bg-secondary/50 rounded-lg p-3">
                <div className="w-8 h-8 rounded-full bg-primary/30 flex items-center justify-center shrink-0 mt-0.5">
                  <span className="text-sm font-bold text-primary">1</span>
                </div>
                <div>
                  <div className="font-medium text-foreground">Center position</div>
                  <div className="text-sm text-muted-foreground">Place your most likely prediction in the middle — it contributes to <span className="text-primary font-medium">4 possible BINGOs</span> (1 row, 1 column, 2 diagonals)</div>
                </div>
              </div>
              <div className="flex items-start gap-3 bg-secondary/50 rounded-lg p-3">
                <div className="w-8 h-8 rounded-full bg-success/30 flex items-center justify-center shrink-0 mt-0.5">
                  <span className="text-sm font-bold text-success">2</span>
                </div>
                <div>
                  <div className="font-medium text-foreground">Diagonal positions</div>
                  <div className="text-sm text-muted-foreground">Your next 8 most likely predictions go on the diagonals — each contributes to <span className="text-success font-medium">3 possible BINGOs</span> (1 row, 1 column, 1 diagonal)</div>
                </div>
              </div>
              <div className="flex items-start gap-3 bg-secondary/50 rounded-lg p-3">
                <div className="w-8 h-8 rounded-full bg-accent/30 flex items-center justify-center shrink-0 mt-0.5">
                  <span className="text-sm font-bold text-accent-foreground">3</span>
                </div>
                <div>
                  <div className="font-medium text-foreground">Remaining positions</div>
                  <div className="text-sm text-muted-foreground">Fill in the rest with your remaining predictions — each contributes to <span className="text-accent-foreground font-medium">2 possible BINGOs</span> (1 row, 1 column)</div>
                </div>
              </div>
            </div>
          </div>

          {/* Email updates */}
          <div className="bg-card border border-border rounded-xl p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-accent/20 flex items-center justify-center">
                <Mail className="w-5 h-5 text-accent-foreground" />
              </div>
              <h2 className="text-xl font-semibold">Monthly Updates</h2>
            </div>
            <p className="text-muted-foreground leading-relaxed">
              Add your email when creating your board to receive <span className="text-foreground font-medium">monthly updates</span> on 
              your predictions. We&apos;ll let you know which predictions have come true and your current score.
            </p>
          </div>

          {/* Prize */}
          <div className="bg-gradient-to-br from-primary/10 to-accent/10 border border-primary/30 rounded-xl p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-primary/30 flex items-center justify-center">
                <Trophy className="w-5 h-5 text-primary" />
              </div>
              <h2 className="text-xl font-semibold">Grand Prize</h2>
            </div>
            <p className="text-muted-foreground leading-relaxed">
              The player with the highest score at the end of the year wins{" "}
              <span className="text-primary font-bold">100 Vellum credits</span>!
            </p>
          </div>
        </div>

        {/* CTA */}
        <div className="mt-12 text-center animate-fade-in" style={{ animationDelay: '0.2s' }}>
          <Link to="/">
            <Button size="lg" className="gap-2">
              <Grid3X3 className="w-5 h-5" />
              View Boards
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
};

export default Rules;
