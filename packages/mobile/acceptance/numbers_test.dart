// S-009, AC-1 and AC-2 in the apps: the same examples as the server (apps/server/acceptance/phone).
import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:nawaina_mobile/src/number.dart';

void main() {
  final examples = (jsonDecode(File('acceptance/phone-numbers.json').readAsStringSync()) as List)
      .cast<Map<String, dynamic>>();
  for (final example in examples) {
    test('AC-1 AC-2 «${example['typed']}» in ${example['country']} is ${example['is']}', () {
      final read = readNumber(example['typed'] as String, example['country'] as String);
      expect(read.state.name, example['is']);
      if (example['number'] != null) {
        expect(read.number, example['number']);
        expect(read.shown, example['shown']);
      }
    });
  }
}
