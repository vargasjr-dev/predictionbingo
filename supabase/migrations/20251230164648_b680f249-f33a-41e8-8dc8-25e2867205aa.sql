-- Create bingo_boards table
CREATE TABLE public.bingo_boards (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT,
  password_hash TEXT NOT NULL,
  year INTEGER NOT NULL DEFAULT 2026,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create bingo_predictions table
CREATE TABLE public.bingo_predictions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  board_id UUID NOT NULL REFERENCES public.bingo_boards(id) ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK (position >= 0 AND position < 25),
  text TEXT NOT NULL DEFAULT '',
  is_correct BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(board_id, position)
);

-- Enable Row Level Security
ALTER TABLE public.bingo_boards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bingo_predictions ENABLE ROW LEVEL SECURITY;

-- Public read access for boards
CREATE POLICY "Anyone can view boards"
ON public.bingo_boards
FOR SELECT
USING (true);

-- Anyone can create boards (no auth required)
CREATE POLICY "Anyone can create boards"
ON public.bingo_boards
FOR INSERT
WITH CHECK (true);

-- Anyone can update boards (password verified in app)
CREATE POLICY "Anyone can update boards"
ON public.bingo_boards
FOR UPDATE
USING (true);

-- Public read access for predictions
CREATE POLICY "Anyone can view predictions"
ON public.bingo_predictions
FOR SELECT
USING (true);

-- Anyone can create predictions
CREATE POLICY "Anyone can create predictions"
ON public.bingo_predictions
FOR INSERT
WITH CHECK (true);

-- Anyone can update predictions
CREATE POLICY "Anyone can update predictions"
ON public.bingo_predictions
FOR UPDATE
USING (true);

-- Create function to update timestamps
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

-- Create triggers for automatic timestamp updates
CREATE TRIGGER update_bingo_boards_updated_at
BEFORE UPDATE ON public.bingo_boards
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_bingo_predictions_updated_at
BEFORE UPDATE ON public.bingo_predictions
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Create indexes for better performance
CREATE INDEX idx_bingo_boards_year ON public.bingo_boards(year);
CREATE INDEX idx_bingo_predictions_board_id ON public.bingo_predictions(board_id);