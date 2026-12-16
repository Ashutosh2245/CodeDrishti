import type { SupportedLanguage } from './types.js';

export const STARTER_TEMPLATES: Record<
  SupportedLanguage,
  { filename: string; code: string; defaultStdin: string }
> = {
  java: {
    filename: 'Main.java',
    defaultStdin: '5\n2 7 11 15 3\n9\n',
    code: `import java.util.*;

public class Main {
    public static int[] twoSum(int[] nums, int target) {
        Map<Integer, Integer> seen = new HashMap<>();
        for (int i = 0; i < nums.length; i++) {
            int complement = target - nums[i];
            if (seen.containsKey(complement)) {
                return new int[] { seen.get(complement), i };
            }
            seen.put(nums[i], i);
        }
        return new int[] { -1, -1 };
    }

    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        int n = sc.hasNextInt() ? sc.nextInt() : 4;
        int[] nums = new int[n];
        for (int i = 0; i < n; i++) {
            nums[i] = sc.hasNextInt() ? sc.nextInt() : i + 2;
        }
        int target = sc.hasNextInt() ? sc.nextInt() : 9;
        int[] ans = twoSum(nums, target);
        System.out.println("Indices: " + ans[0] + ", " + ans[1]);
    }
}
`,
  },
  python: {
    filename: 'main.py',
    defaultStdin: '6\n',
    code: `def fibonacci_memo(n, memo=None):
    if memo is None:
        memo = {}
    if n <= 1:
        return n
    if n in memo:
        return memo[n]
    memo[n] = fibonacci_memo(n - 1, memo) + fibonacci_memo(n - 2, memo)
    return memo[n]


def main():
    raw = input().strip()
    n = int(raw) if raw else 6
    total = 0
    for i in range(n + 1):
        val = fibonacci_memo(i)
        total += val
    print(f"F({n}) = {fibonacci_memo(n)}, Sum = {total}")


if __name__ == "__main__":
    main()
`,
  },
  cpp: {
    filename: 'main.cpp',
    defaultStdin: '5\n1 3 5 7 9\n7\n',
    code: `#include <iostream>
#include <vector>

int binarySearch(const std::vector<int>& arr, int target) {
    int left = 0;
    int right = static_cast<int>(arr.size()) - 1;
    while (left <= right) {
        int mid = left + (right - left) / 2;
        if (arr[mid] == target) {
            return mid;
        } else if (arr[mid] < target) {
            left = mid + 1;
        } else {
            right = mid - 1;
        }
    }
    return -1;
}

int main() {
    int n = 0;
    if (!(std::cin >> n)) return 0;
    std::vector<int> arr(n);
    for (int i = 0; i < n; ++i) {
        std::cin >> arr[i];
    }
    int target = 0;
    std::cin >> target;
    int idx = binarySearch(arr, target);
    std::cout << "Found index: " << idx << std::endl;
    return 0;
}
`,
  },
  javascript: {
    filename: 'main.js',
    defaultStdin: '5\n3 1 4 1 5\n',
    code: `function quickSort(arr) {
  if (arr.length <= 1) {
    return arr;
  }
  const pivot = arr[Math.floor(arr.length / 2)];
  const left = [];
  const middle = [];
  const right = [];
  for (const x of arr) {
    if (x < pivot) left.push(x);
    else if (x > pivot) right.push(x);
    else middle.push(x);
  }
  return [...quickSort(left), ...middle, ...quickSort(right)];
}

const fs = require('fs');
const input = fs.readFileSync(0, 'utf8').trim().split(/\\s+/);
const n = input.length > 0 && input[0] !== '' ? parseInt(input[0], 10) : 5;
const nums = input.slice(1, n + 1).map(Number);
const data = nums.length ? nums : [3, 1, 4, 1, 5];
const sorted = quickSort(data);
console.log('Sorted:', sorted.join(' '));
`,
  },
};
