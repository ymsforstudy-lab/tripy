import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import LoadError from "./LoadError";

const meta = {
  title: "App/LoadError",
  component: LoadError,
  parameters: { layout: "fullscreen" },
  decorators: [
    (Story) => (
      <div className="flex h-screen-safe flex-col bg-gray-white">
        <Story />
      </div>
    ),
  ],
  args: {
    message: "여행 정보를 불러오지 못했어요.\n잠시 후 다시 시도해주세요.",
    onRetry: fn(),
  },
} satisfies Meta<typeof LoadError>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Trips: Story = {};

export const Expenses: Story = {
  args: { message: "지출 내역을 불러오지 못했어요.\n잠시 후 다시 시도해주세요." },
};
