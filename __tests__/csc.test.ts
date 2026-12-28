import {describe, expect, test} from '@jest/globals';
import cscFile from '../.github/csc.json' with {type: 'json'};
describe('csc tests', () => {
  const regexPattern = cscFile['problemMatcher'][0]['pattern'][0]['regexp'];
  const regexResultsMap = cscFile['problemMatcher'][0]['pattern'][0];
  const regex = new RegExp(regexPattern);

  const testCases: Array<{input: string; results: Record<string, string>}> = [
    {
      input:
        'Program.cs(10,79): error CS1002: ; expected [/Users/zacharyeisinger/Documents/repo/setup-dotnet/__tests__/sample-broken-csproj/sample.csproj]',
      results: {
        file: 'Program.cs',
        line: '10',
        column: '79',
        severity: 'error',
        code: 'CS1002',
        message: '; expected',
        fromPath:
          '/Users/zacharyeisinger/Documents/repo/setup-dotnet/__tests__/sample-broken-csproj/sample.csproj'
      }
    },
    {
      input:
        "S:\\Msbuild\\src\\Build\\Evaluation\\ExpressionShredder.cs(33,7): error CS1003: Syntax error, ',' expected [S:\\msbuild\\src\\Build\\Microsoft.Build.csproj > Properties:prop]",
      results: {
        file: 'S:\\Msbuild\\src\\Build\\Evaluation\\ExpressionShredder.cs',
        line: '33',
        column: '7',
        severity: 'error',
        code: 'CS1003',
        message: "Syntax error, ',' expected",
        fromPath:
          'S:\\msbuild\\src\\Build\\Microsoft.Build.csproj > Properties:prop'
      }
    },
    {
      // `dotnet format` style error
      input:
        'C:\\actions-runner\\_work\\Some\\Folder\\SomeFile.cs(222,8): error WHITESPACE: Fix whitespace formatting. Delete 1 characters. [C:\\actions-runner\\_work\\Some\\Folder\\SomeProject.csproj]',
      results: {
        file: 'C:\\actions-runner\\_work\\Some\\Folder\\SomeFile.cs',
        line: '222',
        column: '8',
        severity: 'error',
        code: 'WHITESPACE',
        message: 'Fix whitespace formatting. Delete 1 characters.',
        fromPath: 'C:\\actions-runner\\_work\\Some\\Folder\\SomeProject.csproj'
      }
    },
    {
      // CSC error with whitespace prefix
      input:
        '  /Volumes/Code/ghe_actions-2.301.1/Some/Folder/SomeFile.cs(10,8): error CS1014: A get or set accessor expected [/Volumes/Code/ghe_actions-2.301.1/Some/Folder/SomeProject.csproj]',
      results: {
        file: '/Volumes/Code/ghe_actions-2.301.1/Some/Folder/SomeFile.cs',
        line: '10',
        column: '8',
        severity: 'error',
        code: 'CS1014',
        message: 'A get or set accessor expected',
        fromPath:
          '/Volumes/Code/ghe_actions-2.301.1/Some/Folder/SomeProject.csproj'
      }
    },
    {
      // CSC error with MSBuild prefix
      input:
        '    20>C:\\actions-runner\\_work\\Some\\Folder\\SomeFile.cs(8,2): error CS1014: A get or set accessor expected [C:\\actions-runner\\_work\\Some\\Folder\\SomeProject.csproj]',
      results: {
        file: 'C:\\actions-runner\\_work\\Some\\Folder\\SomeFile.cs',
        line: '8',
        column: '2',
        severity: 'error',
        code: 'CS1014',
        message: 'A get or set accessor expected',
        fromPath: 'C:\\actions-runner\\_work\\Some\\Folder\\SomeProject.csproj'
      }
    }
  ];

  test.each(testCases)(
    'regex matches and parses: $input',
    ({input, results}: {input: string; results: Record<string, string>}) => {
      const matchedResultsArray = input.match(regex);
      expect(matchedResultsArray).not.toBeNull();

      for (const propName in results) {
        const propertyIndex = (regexResultsMap as any)[propName];
        const expectedPropValue = results[propName];
        const matchedPropValue = matchedResultsArray![propertyIndex];
        expect(matchedPropValue).toEqual(expectedPropValue);
      }
    },
    10000
  );
});

describe('project-level NuGet diagnostics', () => {
  test.each([
    {
      input:
        'D:\\a\\repo\\repo\\Tests\\Tests.csproj : warning NU1506: Duplicate PackageVersion items found: Example.Package 1.0.0, Example.Package 1.0.0.',
      file: 'D:\\a\\repo\\repo\\Tests\\Tests.csproj',
      severity: 'warning',
      code: 'NU1506',
      message:
        'Duplicate PackageVersion items found: Example.Package 1.0.0, Example.Package 1.0.0.'
    },
    {
      input:
        '   20>/workspace/a project/App.fsproj: error NU1101: Unable to find package Example. [/workspace/App.sln]',
      file: '/workspace/a project/App.fsproj',
      severity: 'error',
      code: 'NU1101',
      message: 'Unable to find package Example.'
    },
    {
      input:
        'src/App.vbproj : warning NU1608: Package Example uses dependency range [1.0, 2.0).',
      file: 'src/App.vbproj',
      severity: 'warning',
      code: 'NU1608',
      message: 'Package Example uses dependency range [1.0, 2.0).'
    }
  ])('annotates without inventing a source position: $input', expected => {
    const matches = cscFile.problemMatcher.flatMap(({pattern}) => {
      const fields = pattern[0];
      const match = new RegExp(fields.regexp).exec(expected.input);
      if (!match) {
        return [];
      }
      return [
        {
          file: match[fields.file],
          severity: match[fields.severity],
          code: match[fields.code],
          message: match[fields.message],
          line: 'line' in fields ? match[fields.line!] : undefined,
          column: 'column' in fields ? match[fields.column!] : undefined
        }
      ];
    });
    expect(matches).toEqual([
      {
        file: expected.file,
        severity: expected.severity,
        code: expected.code,
        message: expected.message,
        line: undefined,
        column: undefined
      }
    ]);
  });

  test.each([
    'App.csproj : warning MSB4011: A target was imported twice.',
    'Program.cs : warning NU1608: No project path.',
    'App.csproj(12,4): warning NU1506: Has a source position. [App.csproj]',
    'App.csproj : warning NU1506: '
  ])(
    'does not treat an unrelated or incomplete line as project-level: %s',
    input => {
      const matcher = cscFile.problemMatcher.find(
        ({owner}) => owner === 'nuget'
      );
      expect(matcher).toBeDefined();
      expect(new RegExp(matcher!.pattern[0].regexp).test(input)).toBe(false);
    }
  );
});
